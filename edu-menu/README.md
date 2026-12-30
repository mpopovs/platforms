# Museum tools menu

The page at edu.rotkomuzejs.lv, where visitors choose Claypixels or another tool.
It is plain files served by nginx: nothing to build, no Docker, no database.

## Install

On the server:

```bash
mkdir -p /srv/edu
curl -fL https://github.com/mpopovs/platforms/archive/refs/heads/claude/project-thread-46w839.tar.gz \
  | tar -xz -C /srv/edu --strip-components=2 --wildcards '*/edu-menu/*'
sudo ln -s /srv/edu/nginx.conf /etc/nginx/sites-enabled/edu
sudo nginx -t && sudo systemctl reload nginx
```

## Add or change a tool

Edit `/srv/edu/site/tools.js` on the server and reload the page. A tool with
`ready: false` shows as "Drīzumā" / "Coming soon". Installing again replaces this file.

`/claypixels` goes to the museum version of Claypixels on port 8082 of the same
server. When it runs, set `ready: true` for it. A new tool on another port needs
its own `location` in `nginx.conf`.
