-- Incrementar tokenVersion invalida todos los tokens de sesión emitidos antes.
ALTER TABLE `Usuario` ADD COLUMN `tokenVersion` INTEGER NOT NULL DEFAULT 0;
