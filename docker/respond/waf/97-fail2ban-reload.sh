#!/bin/sh
# GĐ5 - RESPOND (RS.MI-1): chạy lúc khởi động container WAF (/docker-entrypoint.d/). Tạo một vòng lặp nền:
# cứ 1 giây so mã băm của /etc/nginx/blocklist/*.conf, nếu đổi thì kiểm tra cấu hình rồi `nginx -s reload`.
# Nhờ vậy Fail2ban (container khác) không cần quyền Docker hay quyền mạng để chặn IP.
(
  sleep 3
  last=""
  while true; do
    cur="$(cat /etc/nginx/blocklist/*.conf 2>/dev/null | md5sum)"
    if [ "$cur" != "$last" ]; then
      if [ -n "$last" ]; then
        if nginx -t -q 2>/dev/null && nginx -s reload 2>/dev/null; then
          echo "fail2ban-reload: nạp lại danh sách chặn ($(cat /etc/nginx/blocklist/*.conf 2>/dev/null | grep -c '^deny') IP)"
        else
          echo "fail2ban-reload: LỖI cấu hình, giữ cấu hình cũ" >&2
        fi
      fi
      last="$cur"
    fi
    sleep 1
  done
) &
