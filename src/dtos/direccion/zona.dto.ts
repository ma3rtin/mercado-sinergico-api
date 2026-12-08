import { Type } from 'class-transformer';
import { IsArray, IsInt, IsNotEmpty, IsString } from 'class-validator';

export class ZonaDTO {
    @IsNotEmpty({ message: 'El nombre es obligatorio' })
    @IsString({ message: 'El nombre debe ser una cadena de texto' })
    nombre!: string;

    @IsNotEmpty({ message: 'Las localidades son obligatorias' })
    @IsArray({ message: 'Las localidades deben ser un array' })
    @Type(() => Number)
    @IsInt({ each: true, message: 'Cada localidad debe ser un número' })
    localidades!: number[];
}