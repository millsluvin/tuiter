# Pulso · Red social estilo Twitter/X para tu comunidad de Discord

Aplicación web en español pensada para comunidades pequeñas de amigos que entran desde Discord. Incluye login con Discord, feed en tiempo real y funciones sociales completas para la comunidad.

## Funcionalidades principales

- **Autenticación con Discord (OAuth2)** con sincronización automática de nombre y avatar en `profiles`.
- **Feed en tiempo real** con pestañas **Global**, **Siguiendo** y **Salseo 👀**.
- **Publicación y edición**: textos hasta 280 caracteres, subida de 1 imagen a Supabase Storage y edición de posts propios con indicador `editado`.
- **Retuits y citas**: retuitear publicaciones o citarlas añadiendo tu propio comentario.
- **Confesiones anónimas**: publicar un tuit sin mostrar tu nombre ni tu foto públicamente (almacenando el `user_id` internamente para moderación).
- **Detector de salseo (`👀`)**: reacción especial para marcar indirectas y ranking en la pestaña **Salseo 👀**.
- **Seguidores y notificaciones en tiempo real**: seguir a otros miembros y recibir avisos de likes, respuestas, retuits, citas, seguidores, ojos 👀 y firmas en el muro (`/notifications`).
- **Perfiles completos**: Estado / Mood estilo Messenger/Discord al lado del nombre, post fijado arriba del perfil, pestaña de retuits, **Muro de firmas** público y sección privada de **Guardados (Bookmarks)**.
- **Webhook opcional de Discord**: notificación automática con embed al publicar nuevos posts.

## Stack tecnológico

- **Next.js (App Router)** + **TypeScript** + **Tailwind CSS**
- **Supabase** (PostgreSQL, Row Level Security, Auth OAuth2 con Discord, Storage y Realtime)
- **Lucide React** para iconografía

---

## Guía paso a paso de configuración

### 1. Crear el proyecto en Supabase y ejecutar el SQL

1. Entra en [Supabase](https://supabase.com) y crea un proyecto nuevo (o abre el que ya tenías).
2. En el menú lateral ve a **SQL Editor** → **New query**.
3. Copia todo el contenido de [`supabase/schema.sql`](./supabase/schema.sql), pégalo en el editor y pulsa **Run**.
   - El script es **idempotente**: sirve tanto para crear la base de datos desde cero como para actualizar una instalación previa de Pulso.
   - Configura las tablas (`profiles`, `posts`, `likes`, `replies`, `retweets`, `follows`, `bookmarks`, `salseo_reactions`, `profile_wall_notes`, `notifications`), políticas RLS, triggers de notificaciones, bucket `post-images` y **Supabase Realtime**.
4. Ve a **Project Settings** → **API** y guarda:
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `anon public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)

---

### 2. Activar el inicio de sesión con Discord

1. En el panel de Supabase ve a **Authentication** → **Providers** → **Discord** y actívalo.
2. Copia la **Callback URL** que muestra Supabase (tendrá el formato `https://<tu-proyecto>.supabase.co/auth/v1/callback`).
3. Abre el [Discord Developer Portal](https://discord.com/developers/applications) y pulsa **New Application**.
4. Ve a **OAuth2** → **General**:
   - En **Redirects**, pega la Callback URL de Supabase y guarda los cambios.
   - Copia el **Client ID** y el **Client Secret** (pulsa *Reset Secret* si aún no lo tienes).
5. Vuelve a Supabase (**Authentication** → **Providers** → **Discord**), pega el **Client ID** y **Client Secret**, y pulsa **Save**.
6. En Supabase ve a **Authentication** → **URL Configuration**:
   - **Site URL** (local): `http://localhost:3000`
   - **Redirect URLs**: añade `http://localhost:3000/auth/callback`

---

### 3. (Opcional) Configurar el Webhook de Discord

Si quieres que cada post nuevo aparezca como un embed en un canal de tu servidor:

1. En Discord, abre **Editar canal** → **Integraciones** → **Webhooks** → **Nuevo Webhook**.
2. Copia la **URL del Webhook** y guárdala para la variable `DISCORD_WEBHOOK_URL`.
3. Si prefieres no usarlo, deja `DISCORD_WEBHOOK_URL` vacía: la app funcionará igual sin errores.

---

### 4. Ejecutar en local

> Requiere **Node.js 18+** instalado en tu equipo.

1. Copia `.env.example` a `.env.local` y completa tus claves:
   ```bash
   cp .env.example .env.local
   ```
2. Instala las dependencias y arranca el servidor de desarrollo:
   ```bash
   npm install
   npm run dev
   ```
3. Abre `http://localhost:3000` en tu navegador.

---

### 5. Desplegar en Vercel

1. Sube la carpeta del proyecto a un repositorio en GitHub, GitLab o Bitbucket.
2. Entra en [Vercel](https://vercel.com), pulsa **Add New...** → **Project** e importa el repositorio (si el código está en una subcarpeta como `comunidad-x`, indícala en **Root Directory**).
3. En **Environment Variables**, añade:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `DISCORD_WEBHOOK_URL` *(opcional)*
4. Pulsa **Deploy**.
5. Una vez tengas el dominio de Vercel (por ejemplo `https://mi-comunidad.vercel.app`), vuelve a **Supabase** → **Authentication** → **URL Configuration**:
   - Actualiza **Site URL** a `https://mi-comunidad.vercel.app`
   - Añade `https://mi-comunidad.vercel.app/auth/callback` en **Redirect URLs** (y `https://*-*.vercel.app/auth/callback` si quieres probar previews).
