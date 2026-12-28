import type { FastifyInstance } from 'fastify'

import { isCloudinaryConfigured } from '../../config/cloudinary.js'

export async function healthRoutes(app: FastifyInstance) {
  app.get('/health', async () => {
    return {
      status: 'ok',
      service: 'ochat-server',
      cloudinaryConfigured: isCloudinaryConfigured(),
      timestamp: new Date().toISOString(),
    }
  })
}
