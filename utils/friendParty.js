/** 好友关系里的另一方。自己是被添加人时，对方在 contactor 上。 */
export function friendParty(friend, selfId) {
  const contactee = friend?.contactee
  const contactor = friend?.contactor
  const self = selfId != null && selfId !== '' ? Number(selfId) : NaN
  if (Number.isFinite(self)) {
    if (Number(contactee?.id) === self && contactor) return contactor
    if (Number(contactor?.id) === self && contactee) return contactee
  }
  return contactee || contactor || friend
}
