import { Type } from 'class-transformer';
import { IsArray, IsInt, IsOptional, Min, ValidateNested } from 'class-validator';

export class StockVarianteItemDTO {
  @Type(() => Number)
  @IsInt({ message: 'El id de la variante debe ser un número entero' })
  @Min(1, { message: 'El id de la variante debe ser mayor a 0' })
  id!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El stock físico debe ser un número entero' })
  @Min(0, { message: 'El stock físico no puede ser negativo' })
  stockFisico!: number | null;
}

export class ActualizarStockVariantesDTO {
  @IsArray({ message: 'Las variantes deben ser un array' })
  @ValidateNested({ each: true })
  @Type(() => StockVarianteItemDTO)
  variantes!: StockVarianteItemDTO[];
}
