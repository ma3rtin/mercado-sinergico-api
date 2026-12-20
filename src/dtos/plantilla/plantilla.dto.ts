import { Type } from 'class-transformer';
import { CaracteristicaDTO } from './caracteristica.dto.js';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

interface CaracteristicaData {
  id?: number;
  nombre: string;
  opciones: Array<{
    id?: number;
    nombre: string;
  }>;
}

export interface PlantillaData {
  id: number;
  nombre: string;
  caracteristicas: CaracteristicaData[];
}

export class PlantillaDTO {
    @IsOptional()
    @IsInt({ message: 'El id debe ser un número entero' })
    id?: number;

    @IsNotEmpty({ message: 'El nombre es obligatorio' })
    @IsString({ message: 'El nombre debe ser una cadena de texto' })
    nombre!: string;
    
    @IsArray({ message: 'Las opciones deben ser un array' })
    @IsNotEmpty({ message: 'Las características no deben estar vacías' })
    @ArrayMinSize(1, { message: 'Las características no deben estar vacías' })
    @ValidateNested({ each: true })
    @Type(() => CaracteristicaDTO)
    caracteristicas!: CaracteristicaDTO[];

    constructor(data?: PlantillaData) {
        if (data) {
            this.id = data.id;
            this.nombre = data.nombre;
            this.caracteristicas = data.caracteristicas.map((c: CaracteristicaData) => new CaracteristicaDTO(c));
        }
    }
}


