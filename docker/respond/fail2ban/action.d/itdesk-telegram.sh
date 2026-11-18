#!/bin/sh
# GĐ5 - RESPOND (RS.CO-2): gửi thông báo chặn/gỡ chặn IP qua Telegram. Gọi bởi action itdesk-telegram.conf.
#   itdesk-telegram.sh <ban|unban> <jail> <ip> <failures> <bantime>
# Không in token ra log; lỗi mạng không làm Fail2ban lỗi (luôn thoát 0).
kind="$1"; jail="$2"; ip="$3"; failures="$4"; bantime="$5"
[ -n "$TELEGRAM_BOT_TOKEN" ] && [ -n "$TELEGRAM_CHAT_ID" ] || exit 0

case "$jail" in
  itdesk-waf)   why="WAF chặn nhiều yêu cầu tấn công" ;;
  itdesk-login) why="Dò mật khẩu đăng nhập" ;;
  *)            why="$jail" ;;
esac
now="$(TZ=Asia/Ho_Chi_Minh date '+%H:%M:%S %d/%m/%Y')"
if [ "$kind" = ban ]; then
  text="🛡️ [RESPOND] Fail2ban ĐÃ CHẶN IP
Lý do: $why ($failures lần vi phạm)
IP: $ip
Thời hạn chặn: $bantime giây
Thời điểm: $now (giờ VN)
NIST CSF 1.1: RS.MI-1, RS.CO-2
Hệ thống: ITDesk (lab)"
else
  text="✅ [RESPOND] Fail2ban gỡ chặn IP $ip ($jail)
Thời điểm: $now (giờ VN)
Hệ thống: ITDesk (lab)"
fi

curl -s -o /dev/null --max-time 10 \
  --data-urlencode "chat_id=$TELEGRAM_CHAT_ID" \
  --data-urlencode "text=$text" \
  "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" || true
exit 0
