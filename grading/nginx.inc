location = /api/grade {
    client_max_body_size 48k;
    proxy_pass http://127.0.0.1:5194;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header Cookie "";
    proxy_set_header Authorization "";
    proxy_read_timeout 55s;
    access_log off;
}
