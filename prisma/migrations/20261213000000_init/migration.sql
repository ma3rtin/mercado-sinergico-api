-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TipoPaquete" AS ENUM ('SINERGICO', 'ENERGICO');

-- CreateTable
CREATE TABLE "Plantilla" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plantilla_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Caracteristica" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "plantillaId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Caracteristica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Opcion" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "caracteristicaId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Opcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductoVariante" (
    "id" SERIAL NOT NULL,
    "productoId" INTEGER NOT NULL,
    "sku" TEXT,
    "stockFisico" INTEGER,
    "precioExtra" DOUBLE PRECISION DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "imagen_url" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductoVariante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductoVarianteOpcion" (
    "id" SERIAL NOT NULL,
    "varianteId" INTEGER NOT NULL,
    "caracteristicaId" INTEGER NOT NULL,
    "opcionId" INTEGER NOT NULL,

    CONSTRAINT "ProductoVarianteOpcion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DisponibilidadVariantePaquete" (
    "id" SERIAL NOT NULL,
    "varianteId" INTEGER NOT NULL,
    "paquetePublicadoId" INTEGER NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisponibilidadVariantePaquete_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Usuario" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "contraseña" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "fecha_nac" TIMESTAMP(3),
    "imagen_url" TEXT,
    "rolId" INTEGER NOT NULL,
    "localidadId" INTEGER,
    "emailVerificadoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TokenVerificacionEmail" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "usadoEn" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenVerificacionEmail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rol" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,

    CONSTRAINT "Rol_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Direccion" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "localidadId" INTEGER NOT NULL,
    "codigo_postal" INTEGER NOT NULL,
    "calle" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "piso" INTEGER,
    "departamento" TEXT,
    "observaciones" TEXT,

    CONSTRAINT "Direccion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Localidad" (
    "id_localidad" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "codigo_postal" INTEGER NOT NULL,

    CONSTRAINT "Localidad_pkey" PRIMARY KEY ("id_localidad")
);

-- CreateTable
CREATE TABLE "Zona" (
    "id_zona" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Zona_pkey" PRIMARY KEY ("id_zona")
);

-- CreateTable
CREATE TABLE "LocalidadZona" (
    "id" SERIAL NOT NULL,
    "localidadId" INTEGER NOT NULL,
    "zonaId" INTEGER NOT NULL,

    CONSTRAINT "LocalidadZona_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Categoria" (
    "id_categoria" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,

    CONSTRAINT "Categoria_pkey" PRIMARY KEY ("id_categoria")
);

-- CreateTable
CREATE TABLE "Marca" (
    "id_marca" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Marca_pkey" PRIMARY KEY ("id_marca")
);

-- CreateTable
CREATE TABLE "Producto" (
    "id_producto" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "precio" DOUBLE PRECISION NOT NULL,
    "imagen_url" TEXT,
    "marca_id" INTEGER NOT NULL,
    "altura" DOUBLE PRECISION,
    "ancho" DOUBLE PRECISION,
    "profundidad" DOUBLE PRECISION,
    "peso" DOUBLE PRECISION,
    "stock" INTEGER,
    "tipo" "TipoPaquete" DEFAULT 'SINERGICO',
    "archivado" BOOLEAN NOT NULL DEFAULT false,
    "plantillaId" INTEGER,
    "categoria_id" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Producto_pkey" PRIMARY KEY ("id_producto")
);

-- CreateTable
CREATE TABLE "ProductoImagen" (
    "id" SERIAL NOT NULL,
    "url" TEXT NOT NULL,
    "productoId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductoImagen_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaqueteBase" (
    "id_paquete_base" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "imagen_url" TEXT,
    "categoria_id" INTEGER NOT NULL,
    "marcaId" INTEGER,
    "tipo" "TipoPaquete" NOT NULL DEFAULT 'SINERGICO',
    "archivado" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaqueteBase_pkey" PRIMARY KEY ("id_paquete_base")
);

-- CreateTable
CREATE TABLE "PaqueteBaseProducto" (
    "id" SERIAL NOT NULL,
    "productoId" INTEGER NOT NULL,
    "paqueteBaseId" INTEGER NOT NULL,

    CONSTRAINT "PaqueteBaseProducto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaquetePublicado" (
    "id_paquete_publicado" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "paqueteBaseId" INTEGER NOT NULL,
    "estadoId" INTEGER NOT NULL,
    "zonaId" INTEGER NOT NULL,
    "fecha_inicio" TIMESTAMP(3) NOT NULL,
    "fecha_fin" TIMESTAMP(3) NOT NULL,
    "cant_productos" INTEGER,
    "cant_productos_reservados" INTEGER NOT NULL DEFAULT 0,
    "cant_usuarios_registrados" INTEGER NOT NULL DEFAULT 0,
    "monto_total" DOUBLE PRECISION,
    "imagen_url" TEXT,
    "tipo" "TipoPaquete" NOT NULL DEFAULT 'SINERGICO',
    "descuento" DOUBLE PRECISION,
    "archivado" BOOLEAN NOT NULL DEFAULT false,
    "ultimaNotificacion" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaquetePublicado_pkey" PRIMARY KEY ("id_paquete_publicado")
);

-- CreateTable
CREATE TABLE "EstadoPaquetePublicado" (
    "id_estado" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,

    CONSTRAINT "EstadoPaquetePublicado_pkey" PRIMARY KEY ("id_estado")
);

-- CreateTable
CREATE TABLE "Pedido" (
    "id_pedido" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "paquetePublicadoId" INTEGER NOT NULL,
    "estadoId" INTEGER NOT NULL,
    "monto_total" DOUBLE PRECISION NOT NULL,
    "descuento_aplicado" DOUBLE PRECISION,
    "paymentId" TEXT,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pedido_pkey" PRIMARY KEY ("id_pedido")
);

-- CreateTable
CREATE TABLE "PedidoDetalle" (
    "id" SERIAL NOT NULL,
    "pedidoId" INTEGER NOT NULL,
    "productoId" INTEGER NOT NULL,
    "varianteId" INTEGER,
    "cantidad" INTEGER NOT NULL,
    "precio_unitario" DOUBLE PRECISION NOT NULL,
    "subtotal" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "PedidoDetalle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstadoPedido" (
    "id_estado" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,

    CONSTRAINT "EstadoPedido_pkey" PRIMARY KEY ("id_estado")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductoVariante_sku_key" ON "ProductoVariante"("sku");

-- CreateIndex
CREATE INDEX "ProductoVariante_productoId_idx" ON "ProductoVariante"("productoId");

-- CreateIndex
CREATE INDEX "ProductoVariante_activo_idx" ON "ProductoVariante"("activo");

-- CreateIndex
CREATE INDEX "ProductoVarianteOpcion_varianteId_idx" ON "ProductoVarianteOpcion"("varianteId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductoVarianteOpcion_varianteId_caracteristicaId_key" ON "ProductoVarianteOpcion"("varianteId", "caracteristicaId");

-- CreateIndex
CREATE INDEX "DisponibilidadVariantePaquete_paquetePublicadoId_idx" ON "DisponibilidadVariantePaquete"("paquetePublicadoId");

-- CreateIndex
CREATE INDEX "DisponibilidadVariantePaquete_varianteId_idx" ON "DisponibilidadVariantePaquete"("varianteId");

-- CreateIndex
CREATE UNIQUE INDEX "DisponibilidadVariantePaquete_varianteId_paquetePublicadoId_key" ON "DisponibilidadVariantePaquete"("varianteId", "paquetePublicadoId");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "TokenVerificacionEmail_tokenHash_key" ON "TokenVerificacionEmail"("tokenHash");

-- CreateIndex
CREATE INDEX "TokenVerificacionEmail_usuarioId_idx" ON "TokenVerificacionEmail"("usuarioId");

-- CreateIndex
CREATE INDEX "TokenVerificacionEmail_expiraEn_idx" ON "TokenVerificacionEmail"("expiraEn");

-- CreateIndex
CREATE UNIQUE INDEX "Rol_nombre_key" ON "Rol"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Direccion_usuarioId_key" ON "Direccion"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Zona_nombre_key" ON "Zona"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "LocalidadZona_localidadId_zonaId_key" ON "LocalidadZona"("localidadId", "zonaId");

-- CreateIndex
CREATE UNIQUE INDEX "Categoria_nombre_key" ON "Categoria"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "Marca_nombre_key" ON "Marca"("nombre");

-- CreateIndex
CREATE INDEX "Producto_plantillaId_idx" ON "Producto"("plantillaId");

-- CreateIndex
CREATE INDEX "Producto_categoria_id_idx" ON "Producto"("categoria_id");

-- CreateIndex
CREATE INDEX "Producto_marca_id_idx" ON "Producto"("marca_id");

-- CreateIndex
CREATE INDEX "Producto_tipo_idx" ON "Producto"("tipo");

-- CreateIndex
CREATE UNIQUE INDEX "PaqueteBaseProducto_productoId_paqueteBaseId_key" ON "PaqueteBaseProducto"("productoId", "paqueteBaseId");

-- CreateIndex
CREATE INDEX "PaquetePublicado_estadoId_idx" ON "PaquetePublicado"("estadoId");

-- CreateIndex
CREATE INDEX "PaquetePublicado_zonaId_idx" ON "PaquetePublicado"("zonaId");

-- CreateIndex
CREATE INDEX "PaquetePublicado_tipo_idx" ON "PaquetePublicado"("tipo");

-- CreateIndex
CREATE UNIQUE INDEX "EstadoPaquetePublicado_nombre_key" ON "EstadoPaquetePublicado"("nombre");

-- CreateIndex
CREATE INDEX "Pedido_usuarioId_idx" ON "Pedido"("usuarioId");

-- CreateIndex
CREATE INDEX "Pedido_paquetePublicadoId_idx" ON "Pedido"("paquetePublicadoId");

-- CreateIndex
CREATE INDEX "Pedido_estadoId_idx" ON "Pedido"("estadoId");

-- CreateIndex
CREATE INDEX "PedidoDetalle_pedidoId_idx" ON "PedidoDetalle"("pedidoId");

-- CreateIndex
CREATE INDEX "PedidoDetalle_productoId_idx" ON "PedidoDetalle"("productoId");

-- CreateIndex
CREATE INDEX "PedidoDetalle_varianteId_idx" ON "PedidoDetalle"("varianteId");

-- CreateIndex
CREATE UNIQUE INDEX "EstadoPedido_nombre_key" ON "EstadoPedido"("nombre");

-- AddForeignKey
ALTER TABLE "Caracteristica" ADD CONSTRAINT "Caracteristica_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "Plantilla"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Opcion" ADD CONSTRAINT "Opcion_caracteristicaId_fkey" FOREIGN KEY ("caracteristicaId") REFERENCES "Caracteristica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductoVariante" ADD CONSTRAINT "ProductoVariante_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id_producto") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductoVarianteOpcion" ADD CONSTRAINT "ProductoVarianteOpcion_varianteId_fkey" FOREIGN KEY ("varianteId") REFERENCES "ProductoVariante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductoVarianteOpcion" ADD CONSTRAINT "ProductoVarianteOpcion_caracteristicaId_fkey" FOREIGN KEY ("caracteristicaId") REFERENCES "Caracteristica"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductoVarianteOpcion" ADD CONSTRAINT "ProductoVarianteOpcion_opcionId_fkey" FOREIGN KEY ("opcionId") REFERENCES "Opcion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisponibilidadVariantePaquete" ADD CONSTRAINT "DisponibilidadVariantePaquete_varianteId_fkey" FOREIGN KEY ("varianteId") REFERENCES "ProductoVariante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisponibilidadVariantePaquete" ADD CONSTRAINT "DisponibilidadVariantePaquete_paquetePublicadoId_fkey" FOREIGN KEY ("paquetePublicadoId") REFERENCES "PaquetePublicado"("id_paquete_publicado") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_rolId_fkey" FOREIGN KEY ("rolId") REFERENCES "Rol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_localidadId_fkey" FOREIGN KEY ("localidadId") REFERENCES "Localidad"("id_localidad") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenVerificacionEmail" ADD CONSTRAINT "TokenVerificacionEmail_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Direccion" ADD CONSTRAINT "Direccion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Direccion" ADD CONSTRAINT "Direccion_localidadId_fkey" FOREIGN KEY ("localidadId") REFERENCES "Localidad"("id_localidad") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocalidadZona" ADD CONSTRAINT "LocalidadZona_localidadId_fkey" FOREIGN KEY ("localidadId") REFERENCES "Localidad"("id_localidad") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocalidadZona" ADD CONSTRAINT "LocalidadZona_zonaId_fkey" FOREIGN KEY ("zonaId") REFERENCES "Zona"("id_zona") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Producto" ADD CONSTRAINT "Producto_marca_id_fkey" FOREIGN KEY ("marca_id") REFERENCES "Marca"("id_marca") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Producto" ADD CONSTRAINT "Producto_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "Plantilla"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Producto" ADD CONSTRAINT "Producto_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "Categoria"("id_categoria") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductoImagen" ADD CONSTRAINT "ProductoImagen_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id_producto") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaqueteBase" ADD CONSTRAINT "PaqueteBase_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "Categoria"("id_categoria") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaqueteBase" ADD CONSTRAINT "PaqueteBase_marcaId_fkey" FOREIGN KEY ("marcaId") REFERENCES "Marca"("id_marca") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaqueteBaseProducto" ADD CONSTRAINT "PaqueteBaseProducto_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id_producto") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaqueteBaseProducto" ADD CONSTRAINT "PaqueteBaseProducto_paqueteBaseId_fkey" FOREIGN KEY ("paqueteBaseId") REFERENCES "PaqueteBase"("id_paquete_base") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaquetePublicado" ADD CONSTRAINT "PaquetePublicado_paqueteBaseId_fkey" FOREIGN KEY ("paqueteBaseId") REFERENCES "PaqueteBase"("id_paquete_base") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaquetePublicado" ADD CONSTRAINT "PaquetePublicado_estadoId_fkey" FOREIGN KEY ("estadoId") REFERENCES "EstadoPaquetePublicado"("id_estado") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaquetePublicado" ADD CONSTRAINT "PaquetePublicado_zonaId_fkey" FOREIGN KEY ("zonaId") REFERENCES "Zona"("id_zona") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pedido" ADD CONSTRAINT "Pedido_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pedido" ADD CONSTRAINT "Pedido_paquetePublicadoId_fkey" FOREIGN KEY ("paquetePublicadoId") REFERENCES "PaquetePublicado"("id_paquete_publicado") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pedido" ADD CONSTRAINT "Pedido_estadoId_fkey" FOREIGN KEY ("estadoId") REFERENCES "EstadoPedido"("id_estado") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoDetalle" ADD CONSTRAINT "PedidoDetalle_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "Pedido"("id_pedido") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoDetalle" ADD CONSTRAINT "PedidoDetalle_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id_producto") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PedidoDetalle" ADD CONSTRAINT "PedidoDetalle_varianteId_fkey" FOREIGN KEY ("varianteId") REFERENCES "ProductoVariante"("id") ON DELETE SET NULL ON UPDATE CASCADE;

