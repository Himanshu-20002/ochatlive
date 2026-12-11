import type { FastifyInstance } from 'fastify'
import { z } from 'zod'

const registerSchema = z.object({
  name: z.string().min(2).max(40),
  age: z.number().int().min(18, 'OChat is strictly for users 18 and above'),
  email: z.string().email().optional(),
  phone: z.string().min(8).optional(),
  gender: z.enum(['BOY', 'GIRL', 'OTHER']).default('OTHER'),
})

export async function authRoutes(app: FastifyInstance) {
  // 18+ Registration + 50 Free Gold Coins Welcome Bonus
  app.post('/api/v1/auth/register', async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Validation failed',
        details: parsed.error.flatten().fieldErrors,
      })
    }

    const { name, age, gender } = parsed.data
    const userId = `usr_${Date.now()}`
    const accessToken = app.jwt.sign({ sub: userId, role: 'USER' }, { expiresIn: '7d' })

    return reply.code(201).send({
      user: {
        id: userId,
        name,
        age,
        gender,
        welcomeBonusCoins: 50,
      },
      accessToken,
    })
  })
}
