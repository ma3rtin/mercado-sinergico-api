import { IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

interface OpcionData {
  id?: number;
  nombre: string;
}

export class OpcionDTO {
    @IsOptional()
    @IsInt({ message: 'El id debe ser un número entero' })
    id?: number;

    @IsOptional()
    @IsInt({ message: 'El id de la característica debe ser un número entero' })
    caracteristicaId?: number;

    @IsNotEmpty({ message: 'El nombre es obligatorio' })
    @IsString({ message: 'El nombre debe ser una cadena de texto' })
    nombre!: string;

    constructor(data?: OpcionData) {
        if (data) {
            this.id = data.id;
            this.nombre = data.nombre;
        }
    }
}