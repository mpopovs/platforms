# Museum tools menu

The page at edu.rotkomuzejs.lv, where visitors choose Claypixels or another tool.
It is plain files served by nginx: nothing to build, no Docker, no database.

## Install

On the server:

```bash
mkdir -p /srv/edu
curl -fL https://github.com/mpopovs/platforms/archive/refs/heads/claude/project-thread-46w839.tar.gz \
  | tar -xz -C /srv/edu --strip-components=2 --wildcards '*/edu-menu/*'
sudo ln -sf /srv/edu/nginx.conf /etc/nginx/sites-enabled/edu
```

The menu listens on `127.0.0.1:8084`. The public address is a separate block in
`/etc/nginx/sites-available/museum`:

```nginx
server {
    listen 80;
    server_name edu.rotkomuzejs.lv;
    client_max_body_size 60m;
    proxy_read_timeout 120s;

    location / {
        proxy_pass http://127.0.0.1:8084;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Then load it and add HTTPS:

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot run -a webroot -w /srv/edu/site -i nginx -d edu.rotkomuzejs.lv --redirect
```

Certbot renews the certificate through `/srv/edu/site`, so keep that folder in place.

## Add or change a tool

Edit `/srv/edu/site/tools.js` on the server and reload the page. A tool with
`ready: false` shows as "Drīzumā" / "Coming soon". Installing again replaces this file,
so keep a copy of it first.

`/claypixels` goes to the museum version of Claypixels on port 8085 of the same
server. A new tool on another port needs its own `location` in `nginx.conf`.

After changing `nginx.conf`, run `sudo nginx -t && sudo systemctl reload nginx`.
If you changed a `listen` line, use `restart` instead of `reload`: a reload can
fail to switch to the new address and keep the old one.
