-- Completar columnas faltantes en instalaciones desde init de forma idempotente,
-- evitando errores si algún entorno previo ya las incorporó manualmente.
SET @has_pp_nombre := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'PaquetePublicado' AND COLUMN_NAME = 'nombre'
);
SET @sql_pp_nombre := IF(
  @has_pp_nombre = 0,
  'ALTER TABLE `PaquetePublicado` ADD COLUMN `nombre` VARCHAR(191) NOT NULL AFTER `id_paquete_publicado`',
  'SELECT 1'
);
PREPARE stmt_pp_nombre FROM @sql_pp_nombre;
EXECUTE stmt_pp_nombre;
DEALLOCATE PREPARE stmt_pp_nombre;

UPDATE `PaquetePublicado` pp
JOIN `PaqueteBase` pb ON pb.`id_paquete_base` = pp.`paqueteBaseId`
SET pp.`nombre` = pb.`nombre`
WHERE @has_pp_nombre = 0;

SET @has_dir_obs := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Direccion' AND COLUMN_NAME = 'observaciones'
);
SET @sql_dir_obs := IF(
  @has_dir_obs = 0,
  'ALTER TABLE `Direccion` ADD COLUMN `observaciones` VARCHAR(191) NULL',
  'SELECT 1'
);
PREPARE stmt_dir_obs FROM @sql_dir_obs;
EXECUTE stmt_dir_obs;
DEALLOCATE PREPARE stmt_dir_obs;

SET @has_ped_payment := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Pedido' AND COLUMN_NAME = 'paymentId'
);
SET @sql_ped_payment := IF(
  @has_ped_payment = 0,
  'ALTER TABLE `Pedido` ADD COLUMN `paymentId` VARCHAR(191) NULL',
  'SELECT 1'
);
PREPARE stmt_ped_payment FROM @sql_ped_payment;
EXECUTE stmt_ped_payment;
DEALLOCATE PREPARE stmt_ped_payment;
