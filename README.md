# NMS website

The web interface of the NMS. It is built with Next.js 16 and React 19 and talks to the NMS API
(repository `NMS-SYSTEM-ENTERPRISE-BACKEND-UPDATED`).

## Requirements

- Node.js 20.9 or newer (22 is used on the development server)
- A running NMS API on port 8005

## Start for development

```bash
npm ci --legacy-peer-deps
npm run dev
```

Open `http://<server-ip>:3000`. A saved file is visible at once.

If you open the website from another PC, the address of the server has to be listed in `allowedDevOrigins` in
`next.config.mjs`. Otherwise the page stays blank.

## Start with the server

```bash
sudo scripts/autostart/install.sh          # install the service nms-web and start it
sudo scripts/autostart/install.sh remove   # remove it again
journalctl -u nms-web -n 50                # show the log
```

The paths and the user in `scripts/autostart/nms-web.service` are those of the development server. Change them first
on another server.

## Address of the API

The website uses port 8005 of the server it is opened from. Two optional settings change this. They are read when the
website is built:

| Setting | Meaning |
|---|---|
| `NEXT_PUBLIC_API_URL` | Full address, e.g. `http://192.168.1.10:8005/api/v1/` |
| `NEXT_PUBLIC_API_PORT` | Only another port |

## Packages for clients

Clients do not install this repository. The script `client_deployment/scripts/create_package.sh` in the backend
repository builds the website and adds it to the client package, together with Node.js.

## Folders

| Folder | Content |
|---|---|
| `src/app` | Addresses of the pages |
| `src/screens` | The screens behind the pages |
| `src/components` | Parts of the screens (`features`), general parts (`ui`) and the frame of the page (`layout`) |
| `src/contexts`, `src/hooks` | Data and logic of the screens |
| `src/networking`, `src/services` | Requests to the API, sign-in and session |
| `src/utils` | Helpers and fixed values |
| `src/manual` | User manual inside the website |
| `src/developer-docs` | Developer pages, left out of client packages |
| `scripts` | Start with the server, and the list of icons for use without internet |

## Icons

The icons work without internet. `npm run dev` and `npm run build` collect them into `src/assets/icons/icons.json`.
Write icon names in full, e.g. `'mdi:server'`, otherwise they are not found.
