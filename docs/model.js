export function odds(demand, applicants, average = 1) {
  if (!(demand > 0) || !Number.isInteger(applicants) || applicants < 1 || !(average >= 1)) return null
  const single = Math.min(1, average / demand)
  const none = (1 - single) ** applicants
  return { single, none, chance: 1 - none }
}

export function maxLots({price, lot}) {
  return price > 0 && lot > 0 ? Math.floor(20000000 / (Math.round(price * 100) * lot)) : 0
}
