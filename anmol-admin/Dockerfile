# Build stage
FROM node:22-alpine AS builder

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
RUN npm ci --only=production

# Copy built application from builder
COPY --from=builder /repo/anmol-admin/.next ./.next
COPY --from=builder /repo/anmol-admin/public ./public
COPY --from=builder /repo/anmol-admin/next.config.js ./next.config.js

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

USER nodejs

# Expose port
EXPOSE 3002

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3002', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Start application
CMD ["npm", "start"]
