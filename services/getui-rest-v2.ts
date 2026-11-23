/**
 * 服务端 RestAPI V2 离线推送约定。
 * MasterSecret 只放服务端，不要写入 App / .env。
 *
 * 鉴权：POST https://restapi.getui.com/v2/{appId}/auth
 * 推送：POST https://restapi.getui.com/v2/{appId}/push/single/cid
 *
 * 一次请求必须同时带：
 * - push_message：个推在线通道。iOS 在线只能用 transmission 透传
 * - push_channel：厂商 / APNs 离线通道。不传就收不到杀进程消息
 *
 * 点击 extras 固定为：
 * { dtype: "member" | "group", destination: id, name?, avatar? }
 */
export type GetuiPushExtras = {
  dtype: 'member' | 'group'
  destination: number | string
  name?: string
  avatar?: string
}

export function buildGetuiImPushBody(params: {
  requestId: string
  cid: string
  title: string
  body: string
  extras: GetuiPushExtras
  /** 测试阶段华为等厂商可开 target_user_type=1，上线前关掉 */
  vendorTest?: boolean
}) {
  const extras = JSON.stringify(params.extras)
  return {
    request_id: params.requestId,
    audience: { cid: [params.cid] },
    push_message: {
      transmission: extras,
    },
    push_channel: {
      android: {
        ups: {
          notification: {
            title: params.title,
            body: params.body,
            click_type: 'payload',
            payload: extras,
          },
          options: params.vendorTest
            ? {
                HW: { '/message/android/target_user_type': 1 },
                HO: { '/android/targetUserType': 1 },
                XM: { skip_quota: true },
                VV: { classification: 1 },
                OP: { channel_id: 'push_oplus_category_service' },
              }
            : undefined,
        },
      },
      ios: {
        type: 'notify',
        aps: {
          alert: {
            title: params.title,
            body: params.body,
          },
          sound: 'default',
        },
        payload: extras,
      },
    },
  }
}
