import { Type } from 'class-transformer';
import { IsArray, IsInt, IsOptional, Min } from 'class-validator';

export class MarcarPedidosEnCaminoDTO {
  @IsOptional()
  @IsArray({ message: 'pedidoIds debe ser un array' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'Cada ID de pedido debe ser un número entero' })
  @Min(1, { each: true, message: 'Cada ID de pedido debe ser mayor a 0' })
  pedidoIds?: number[];
}
