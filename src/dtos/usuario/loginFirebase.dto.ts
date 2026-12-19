import { IsOptional, IsString } from 'class-validator';

export class LoginFirebaseDTO {
  @IsOptional()
  @IsString({ message: 'El token debe ser una cadena de texto' })
  token?: string;
}
