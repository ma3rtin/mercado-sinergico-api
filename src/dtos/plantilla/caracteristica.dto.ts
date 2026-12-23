import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { OpcionDTO } from './opcion.dto.js';

interface OpcionData {
  id?: number;
  nombre: string;
}

interface CaracteristicaData {
  id?: number;
  nombre: string;
  opciones: OpcionData[];
}

export class CaracteristicaDTO{
    
    @IsOptional()
    @IsInt({ message: 'El id debe ser un número entero' })
    id?: number;

    @IsOptional()
    @IsInt({ message: 'El id de la plantilla debe ser un número entero' })
    plantillaId?: number;

    @IsNotEmpty({ message: 'El nombre es obligatorio' })
    @IsString({ message: 'El nombre debe ser una cadena de texto' })
    nombre!: string;

    @IsArray({ message: 'Las opciones deben ser un array' })
    @IsNotEmpty({ message: 'Las opciones no deben estar vacías' })
    @ArrayMinSize(1, { message: 'Las opciones no deben estar vacías' })
    @ValidateNested({ each: true })
    @Type(() => OpcionDTO)
    opciones!: OpcionDTO[];

    constructor(data?: CaracteristicaData) {
        if (data) {
            this.id = data.id;
            this.nombre = data.nombre;
            this.opciones = data.opciones.map((o: OpcionData) => new OpcionDTO(o));
        }
    }
}