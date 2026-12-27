# Build stage
FROM node:22-alpine AS builder

ARG NEXT_PUBLIC_API_URL=http://localhost:3001/trpc
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3002
ARG NEXT_PUBLIC_STORE_ADDRESS=""
ARG NEXT_PUBLIC_STORE_GSTIN=""
ARG NEXT_PUBLIC_STORE_UPI=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_STORE_ADDRESS=$NEXT_PUBLIC_STORE_ADDRESS \
    NEXT_PUBLIC_STORE_GSTIN=$NEXT_PUBLIC_STORE_GSTIN \
    NEXT_PUBLIC_STORE_UPI=$NEXT_PUBLIC_STORE_UPI

WORKDIR /repo/anmol-backend
COPY anmol-backend/package*.json ./
RUN npm ci
COPY anmol-backend/prisma ./prisma
COPY anmol-backend/src ./src
RUN npx prisma generate --schema=prisma/schema.prisma

WORKDIR /repo/anmol-admin
COPY anmol-admin/package*.json ./
RUN npm ci
COPY anmol-admin/ ./
RUN npm run build

# Runtime stage
FROM node:22-alpine

WORKDIR /app

# Copy package files
COPY anmol-admin/package*.json ./

# Install production dependencies only
RUN npm ci --omit=dev

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

# Copy built application from builder
COPY --from=builder --chown=nodejs:nodejs /repo/anmol-admin/.next ./.next
COPY --from=builder --chown=nodejs:nodejs /repo/anmol-admin/public ./public
COPY --from=builder --chown=nodejs:nodejs /repo/anmol-admin/next.config.js ./next.config.js

USER nodejs

# Expose port
EXPOSE 3002

# Health check (probe /login since / redirects 307 when unauthenticated)
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3002/login', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Start application
CMD ["npm", "start"]
