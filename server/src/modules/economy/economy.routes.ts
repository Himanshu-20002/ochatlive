import type { FastifyInstance } from 'fastify'

const GOLD_COIN_PACKAGES = [
  { id: 1, coins: 1000, priceInr: 99 },
  { id: 2, coins: 2500, priceInr: 199 },
  { id: 3, coins: 5000, priceInr: 299 },
  { id: 4, coins: 11000, priceInr: 499 },
  { id: 5, coins: 20000, priceInr: 749 },
  { id: 6, coins: 45000, priceInr: 1299 },
  { id: 7, coins: 75000, priceInr: 1599 },
  { id: 8, coins: 125000, priceInr: 2006 },
  { id: 9, coins: 250000, priceInr: 3012 },
  { id: 10, coins: 500000, priceInr: 4097 },
]

const SUBSCRIPTION_PLANS = [
  { id: 'BASIC', name: 'Basic', priceInrMonthly: 99 },
  { id: 'PREMIUM', name: 'Premium', priceInrMonthly: 299 },
  { id: 'VIP_PRO', name: 'VIP Pro', priceInrMonthly: 499 },
]

export async function economyRoutes(app: FastifyInstance) {
  app.get('/api/v1/economy/packages', async () => {
    return {
      packages: GOLD_COIN_PACKAGES,
      subscriptions: SUBSCRIPTION_PLANS,
      customRoomCrownCost: 25,
      streamerConversion: { earnedCoins: 1000, inrValue: 100 },
    }
  })
}
