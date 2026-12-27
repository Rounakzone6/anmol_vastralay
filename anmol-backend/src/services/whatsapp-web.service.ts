import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import makeWASocket, {
  DisconnectReason,
  fetchLatestWaWebVersion,
  type WAVersion,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import { PrismaService } from './prisma.service';
import { usePrismaAuthState } from './whatsapp-auth';
import { ChatbotService } from './chatbot.service';

@Injectable()
export class WhatsappWebService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsappWebService.name);
  private sock: ReturnType<typeof makeWASocket> | null = null;
  private isReady = false;

  private qrCode: string | null = null;
  private isShuttingDown = false;
  private isExplicitLogout = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectDelay = 5000;
  private webVersion?: WAVersion;
  private refreshVersionAt = 0;
  private seenMessageIds = new Set<string>();
  private credsSaveChain: Promise<void> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    private readonly chatbotService: ChatbotService,
  ) {}

  async onModuleInit() {
    this.isShuttingDown = false;
    this.logger.log(
      'Initializing Baileys WhatsApp Web Client in background...',
    );
    this.startConnection();
  }

  async onModuleDestroy() {
    this.isShuttingDown = true;
    this.clearReconnectTimer();
    if (this.sock) {
      // Closing the transport preserves the DB-backed auth state across
      // deploys/restarts. An explicit admin logout is the only operation that
      // should invalidate the WhatsApp session.
      this.sock.ws?.close();
      this.sock = null;
      this.isReady = false;
    }
  }

  private startConnection() {
    void this.connectToWhatsApp().catch((err) => {
      this.logger.error('Failed to initialize WhatsApp', err);
      this.retryConnection();
    });
  }

  private retryConnection() {
    this.scheduleReconnect(this.reconnectDelay);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, 300000);
  }

  private async connectToWhatsApp() {
    if (this.isShuttingDown) return;

    const { state, saveCreds } = await usePrismaAuthState(this.prisma);
    if (Date.now() >= this.refreshVersionAt) {
      const { version, isLatest } = await fetchLatestWaWebVersion({
        signal: AbortSignal.timeout(6000),
      });
      // Baileys returns its bundled version when the lookup fails.
      if (isLatest || !this.webVersion) this.webVersion = version;
      this.refreshVersionAt = Date.now() + (isLatest ? 3600000 : 60000);
      if (!isLatest) this.logger.warn('Using fallback WhatsApp Web version');
    }
    if (this.isShuttingDown) return;

    if (this.sock) {
      try {
        this.sock.ev.removeAllListeners('connection.update');
        this.sock.ev.removeAllListeners('creds.update');
        this.sock.ev.removeAllListeners('messages.upsert');
        this.sock.ws?.close();
      } catch {
        // Ignore stale socket teardown errors
      }
      this.sock = null;
    }

    this.sock = makeWASocket({
      version: this.webVersion,
      auth: state,
      printQRInTerminal: false,
      logger: pino({ level: 'silent' }), // Suppress baileys internal logs for cleaner console
    });

    this.sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        this.qrCode = qr; // Save for frontend polling
        this.logger.log(
          'New WhatsApp QR code generated. Please scan it from the Admin Panel.',
        );
      }

      if (connection === 'close') {
        const status = (lastDisconnect?.error as Boom)?.output?.statusCode;
        this.isReady = false;
        this.qrCode = null;

        if (this.isShuttingDown || this.isExplicitLogout) return;

        if (status !== DisconnectReason.loggedOut) {
          if (status === 405) this.refreshVersionAt = 0;
          this.logger.warn(
            `WhatsApp disconnected (${status ?? 'unknown'}), retrying in ${this.reconnectDelay / 1000}s`,
          );
          this.retryConnection();
        } else {
          // A logout from the phone invalidates the Baileys credentials.
          void this.clearAuthStateAndReconnect(
            'WhatsApp was logged out from the phone',
          );
        }
      } else if (connection === 'open') {
        this.reconnectDelay = 5000;
        this.isReady = true;
        this.qrCode = null;
        this.logger.log('✓ WhatsApp Web (Baileys) is connected and ready!');
      }
    });

    this.sock.ev.on('creds.update', () => {
      this.credsSaveChain = this.credsSaveChain
        .then(() => saveCreds())
        .catch((err) => this.logger.error('Failed to persist WhatsApp creds', err));
    });

    this.sock.ev.on('messages.upsert', async (m) => {
      if (m.type === 'notify') {
        for (const msg of m.messages) {
          if (!msg.key.fromMe && msg.message) {
            const msgId = msg.key.id;
            if (msgId) {
              if (this.seenMessageIds.has(msgId)) continue;
              this.seenMessageIds.add(msgId);
              if (this.seenMessageIds.size > 500) {
                const oldest = this.seenMessageIds.values().next().value;
                if (oldest) this.seenMessageIds.delete(oldest);
              }
            }
            const rawText =
              msg.message.conversation || msg.message.extendedTextMessage?.text;
            if (rawText) {
              void this.handleIncomingMessage(
                msg.key.remoteJid,
                rawText.trim().slice(0, 1000),
                msg.key.remoteJidAlt,
              );
            }
          }
        }
      }
    });
  }

  private async handleIncomingMessage(
    jid: string | null | undefined,
    text: string,
    alternate?: string | null,
  ) {
    if (!jid || !this.sock || !/^\d+@(s\.whatsapp\.net|lid)$/.test(jid)) return;
    try {
      // Linked-device identifiers aren't phone numbers. Never use a group or partial number as a customer ID.
      const phoneJid = [jid, alternate].find((id) =>
        id?.endsWith('@s.whatsapp.net'),
      );
      const user = phoneJid
        ? await this.chatbotService.findWhatsappUser(phoneJid.split('@')[0])
        : null;

      if (user) {
        // Check if user has an OPEN or IN_PROGRESS ticket
        const openTicket = await this.prisma.$primary().supportTicket.findFirst({
          where: { userId: user.id, status: { in: ['OPEN', 'IN_PROGRESS'] } },
        });

        if (openTicket) {
          // User has an open ticket. Route to Human Helpdesk instead of AI.
          await this.prisma.ticketMessage.create({
            data: {
              ticketId: openTicket.id,
              sender: 'CUSTOMER',
              text,
            },
          });
          this.logger.log(
            `Routed message to OPEN ticket ${openTicket.id} for user ${user.id}`,
          );
          return; // Do not process with AI
        }
      }

      // No open ticket, let AI handle it
      const reply = await this.chatbotService.processMessage(
        { userId: user?.id ?? null },
        text,
      );
      await this.sock.sendMessage(jid, { text: reply });
      this.logger.log(`Replied to ${jid} via AI Chatbot`);
    } catch (err) {
      this.logger.error('Error handling incoming message', err);
    }
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(delayMs: number) {
    if (this.isShuttingDown || this.reconnectTimer) return;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.startConnection();
    }, delayMs);
  }

  private async clearAuthStateAndReconnect(reason: string) {
    if (this.isShuttingDown) return;

    this.clearReconnectTimer();
    try {
      await this.prisma.whatsappSession.deleteMany();
      this.logger.warn(`${reason}; cleared WhatsApp sessions from database.`);
    } catch (err) {
      this.logger.error('Failed to clear WhatsApp sessions from DB', err);
    } finally {
      this.isExplicitLogout = false;
      this.scheduleReconnect(2000);
    }
  }

  getStatus() {
    return {
      isReady: this.isReady,
      qrCode: this.qrCode,
    };
  }

  async logout() {
    if (!this.sock) {
      await this.prisma.whatsappSession.deleteMany();
      this.isExplicitLogout = false;
      this.scheduleReconnect(2000);
      return false;
    }

    this.isExplicitLogout = true;
    try {
      await this.sock.logout();
    } finally {
      this.sock = null;
      this.isReady = false;
      this.qrCode = null;
      await this.prisma.whatsappSession.deleteMany();
      this.logger.log(
        'Cleared WhatsApp sessions from database after admin logout.',
      );
      this.isExplicitLogout = false;
      this.scheduleReconnect(2000);
    }
    return true;
  }

  /**
   * Send a WhatsApp message to a phone number.
   */
  async sendMessage(phone: string, message: string): Promise<boolean> {
    if (!this.isReady || !this.sock) {
      this.logger.warn(
        `Cannot send message to ${phone}, WhatsApp Web Client is not ready.`,
      );
      return false;
    }

    try {
      let cleanedPhone = phone.replace(/[^0-9]/g, '');
      if (cleanedPhone.startsWith('0') && cleanedPhone.length === 11) {
        cleanedPhone = '91' + cleanedPhone.slice(1);
      } else if (cleanedPhone.length === 10) {
        cleanedPhone = '91' + cleanedPhone;
      }

      const jid = `${cleanedPhone}@s.whatsapp.net`;
      await this.sock.sendMessage(jid, { text: message });
      this.logger.log(`Successfully sent message to ${phone}`);
      return true;
    } catch (err) {
      this.logger.error(`Failed to send message to ${phone}:`, err);
      return false;
    }
  }

  /**
   * Send a WhatsApp document message (like PDF) to a phone number.
   */
  async sendDocument(
    phone: string,
    documentData: Buffer | { url: string },
    fileName: string,
    caption?: string,
  ): Promise<boolean> {
    if (!this.isReady || !this.sock) {
      this.logger.warn(
        `Cannot send document to ${phone}, WhatsApp Web Client is not ready.`,
      );
      return false;
    }

    try {
      let cleanedPhone = phone.replace(/[^0-9]/g, '');
      if (cleanedPhone.startsWith('0') && cleanedPhone.length === 11) {
        cleanedPhone = '91' + cleanedPhone.slice(1);
      } else if (cleanedPhone.length === 10) {
        cleanedPhone = '91' + cleanedPhone;
      }

      const jid = `${cleanedPhone}@s.whatsapp.net`;
      await this.sock.sendMessage(jid, {
        document: documentData,
        mimetype: 'application/pdf',
        fileName,
        caption,
      });
      this.logger.log(`Successfully sent document to ${phone}`);
      return true;
    } catch (err) {
      this.logger.error(`Failed to send document to ${phone}:`, err);
      return false;
    }
  }
}
