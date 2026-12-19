import { IsBoolean } from 'class-validator';

export class ArchivarDTO {
  @IsBoolean({ message: 'El campo "archivado" debe ser un booleano' })
  archivado!: boolean;
}
