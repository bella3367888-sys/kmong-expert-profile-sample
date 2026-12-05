// Cloudflare Email Routing → Email Worker.
// 받는 도메인으로 온 모든 메일(catch-all)을 서비스의 /api/inbound로 넘긴다.
// Cloudflare 대시보드 → Workers → 이 코드를 붙여넣고, 변수에 APP_URL과 INBOUND_SECRET(서버 .env와 같은 값)을 넣는다.
export default {
  async email(message, env) {
    const raw = await new Response(message.raw).arrayBuffer();
    const res = await fetch(`${env.APP_URL}/api/inbound`, {
      method: "POST",
      headers: {
        "content-type": "message/rfc822",
        "x-inbound-secret": env.INBOUND_SECRET,
        "x-rcpt-to": message.to,
      },
      body: raw,
    });
    // 서버가 일시적으로 안 되면 거절해서 보낸 쪽이 나중에 다시 보내게 한다.
    if (res.status >= 500) message.setReject("temporary failure, please retry");
  },
};
