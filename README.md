# 🛒 Mercado Sinérgico - API

API del proyecto **Mercado Sinérgico**, una plataforma que conecta a usuarios interesados en comprar productos directamente a fabricantes, permitiendo realizar compras colectivas al por mayor para obtener mejores precios.  
El backend gestiona usuarios, productos, pedidos, pagos y coordinación de envíos.

---

## 🚀 Stack Tecnológico

![Node.js](https://img.shields.io/badge/Node.js-20.x-green?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6.x-darkgreen?logo=prisma&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-13.x-red?logo=firebase&logoColor=white)

---

## ⚙️ Instalación y configuración

### 1. Clonar el repositorio
```bash
git clone https://github.com/ma3rtin/mercado-sinergico-api.git
cd mercado-sinergico-api
```

### 2. Instalar dependencias
```bash
npm install
```

### 3. Configurar variables de entorno
Copiar `.env.example` a `.env` y reemplazar los placeholders por credenciales **de prueba** (base local, usuarios de prueba de Mercado Pago, etc.). Nunca usar valores de producción en local: leer la advertencia al principio de `.env.example`.

Los placeholders pasan la validación de arranque, así que un valor sin reemplazar no frena el servidor: falla recién al usar ese servicio.

### 4. Base de datos PostgreSQL, migraciones y seed
Podés usar un PostgreSQL local (`docker compose up -d`) o una base de desarrollo en Supabase (configurando `DATABASE_URL` con Transaction Pooler `:6543` y `DIRECT_URL` con Session Pooler `:5432`).

```bash
npx prisma migrate deploy
npm run seed
```

- `npm run seed` carga de forma idempotente los **datos de referencia** (roles, estados, zonas, localidades, categorías y marcas base).
- `npm run seed:demo` *(sólo desarrollo/local)* carga además usuarios, productos y paquetes de prueba iniciales.

### 5. Iniciar el servidor
```bash
npm run dev
```

La API estará disponible en `http://localhost:3000`.

---

## 🧠 Descripción general

- API REST construida en **Node.js** con **TypeScript**.  
- ORM gestionado con **Prisma**.  
- Autenticación mediante **Firebase**.  
- Arquitectura modular para fácil mantenimiento y escalabilidad.
