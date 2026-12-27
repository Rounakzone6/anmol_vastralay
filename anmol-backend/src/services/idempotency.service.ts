import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { redis } from '@backend/config/redis.config';
import { TRPCError } from '@trpc/server';

const RELEASE_LOCK_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
if string.find(raw, ARGV[1], 1, true) then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  /**
   * Executes an action with strict CP idempotency guarantees.
   * Prevents duplicate execution during network partitions, client retries, or double submissions.
   *
   * @param key Unique idempotency key (e.g., "idemp:order:usr123:req456")
   * @param ttlSeconds Lock / result retention duration in seconds
   * @param action The transactional logic to execute
   */
  async execute<T>(
    key: string,
    ttlSeconds = 300,
    action: () => Promise<T>,
  ): Promise<T> {
    const fullKey = `idemp:${key}`;
    const lockToken = randomUUID();
    let lockOwned = false;
    let actionCompleted = false;

    try {
      // 1. Acquire atomic distributed lock using SET NX with an ownership token
      const lockAcquired = await redis.set(
        fullKey,
        JSON.stringify({
          status: 'PENDING',
          token: lockToken,
          createdAt: Date.now(),
        }),
        'EX',
        ttlSeconds,
        'NX',
      );

      if (!lockAcquired) {
        const existingData = await redis.get(fullKey);
        if (existingData) {
          try {
            const parsed = JSON.parse(existingData) as {
              status?: string;
              result?: T;
            };
            if (parsed.status === 'COMPLETED') {
              this.logger.log(
                `Idempotency replay: Returning cached result for "${key}"`,
              );
              return parsed.result as T;
            }
          } catch {
            // Fall through to conflict if payload is unreadable
          }
        }

        throw new TRPCError({
          code: 'CONFLICT',
          message:
            'A concurrent request with the same idempotency key is already processing. Please wait.',
        });
      }

      lockOwned = true;

      // 2. Execute the critical operation
      const result = await action();
      actionCompleted = true;

      // 3. Store completed result for replay; if Redis fails post-commit, keep the PENDING lock
      // rather than deleting it so a retry cannot double-execute the committed side effect.
      await redis.set(
        fullKey,
        JSON.stringify({ status: 'COMPLETED', result }),
        'EX',
        ttlSeconds,
      );

      return result;
    } catch (err: any) {
      if (lockOwned && !actionCompleted) {
        try {
          await redis.eval(RELEASE_LOCK_SCRIPT, 1, fullKey, lockToken);
        } catch (cleanupErr: any) {
          this.logger.debug(
            `Failed to clean idempotency key "${fullKey}": ${cleanupErr?.message}`,
          );
        }
      }

      throw err;
    }
  }
}
