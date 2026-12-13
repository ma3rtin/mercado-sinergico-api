import { v2 as cloudinary } from 'cloudinary';
import axios from 'axios';
import streamifier from 'streamifier';
import pLimit from 'p-limit';
import { CustomError } from '../errors/custom.error.js';
import { logger } from '../utils/logger.js';

const MAX_DIMENSION = 1200;
const WEBP_QUALITY = 80;
const UPLOAD_TIMEOUT_MS = 15000;

export class ImagenService {
  constructor() {}

  // Compartido por creación y edición de productos, y por la edición de
  // variantes individuales (VarianteService.actualizarVariante): el timeout
  // de acá protege a los tres flujos, no solo a la creación de productos.
  //
  // El resize/recompresión se delega a Cloudinary vía "incoming transformation"
  // en vez de procesarlo acá con sharp: en un contenedor de CPU compartida
  // (0.1-0.2 vCPU), decodificar+recodificar 16 imágenes secuencialmente
  // dominaba el tiempo de la request y disparaba 504 en el gateway. Subir el
  // buffer original y dejar que Cloudinary transforme del otro lado saca ese
  // costo de CPU del contenedor.
  public uploadToCloudinary = async (
    buffer: Buffer,
    folder = 'mercado_sinergico'
  ): Promise<string> => {
    const start = Date.now();

    const subir = (): Promise<string> =>
      new Promise<string>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder,
            // format: 'webp' convierte el asset guardado. Ojo: fetch_format:'auto'
            // NO sirve acá — es una feature de entrega (f_auto en la URL), como
            // transformación de subida se ignora y el asset queda en su formato
            // original, ~2.4x más pesado que el WebP que producía sharp.
            format: 'webp',
            transformation: [
              { width: MAX_DIMENSION, height: MAX_DIMENSION, crop: 'limit', quality: WEBP_QUALITY },
            ],
          },
          (error, result) => {
            if (error) {
              logger.error('imagen.cloudinary_error', {
                folder,
                duracionMs: Date.now() - start,
                error,
              });
              return reject(error);
            }
            if (!result?.secure_url) {
              logger.error('imagen.cloudinary_sin_url', {
                folder,
                duracionMs: Date.now() - start,
              });
              return reject(new Error('No se obtuvo URL segura de Cloudinary'));
            }
            logger.info('imagen.cloudinary_subida', {
              folder,
              duracionMs: Date.now() - start,
            });
            resolve(result.secure_url);
          }
        );
        streamifier.createReadStream(buffer).pipe(stream);
      });

    let timeoutId!: NodeJS.Timeout;
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(
          new CustomError(
            `No se pudo subir la imagen: se superó el límite de ${UPLOAD_TIMEOUT_MS / 1000} segundos. Intentá de nuevo en unos minutos.`,
            500
          )
        );
      }, UPLOAD_TIMEOUT_MS);
    });

    try {
      return await Promise.race([subir(), timeout]);
    } finally {
      clearTimeout(timeoutId);
    }
  };

  // Sube un lote de archivos a Cloudinary con concurrencia controlada.
  // - Reutilizable por cualquier controller mediante tipado estructural { buffer: Buffer }[].
  // - Promise.all preserva el orden por índice (urls[0] = icono en createProducto).
  // - Fail-fast idéntico al Promise.all anterior.
  // - folder?: string — undefined dispara el default 'mercado_sinergico' de uploadToCloudinary.
  // - limite sube de 3 a 6: sin sharp, la request es I/O de red, no CPU, y
  //   soporta más subidas simultáneas sin saturar el contenedor.
  public subirArchivosEnLotes = async (
    archivos: { buffer: Buffer }[],
    limite = 6,
    folder?: string
  ): Promise<string[]> => {
    const limit = pLimit(limite);
    return Promise.all(
      archivos.map((archivo) =>
        limit(() => this.uploadToCloudinary(archivo.buffer, folder))
      )
    );
  };

  public async uploadFromUrl(
    imageUrl: string,
    folder = 'mercado_sinergico'
  ): Promise<string> {
    const response = await axios.get(imageUrl, { responseType: 'arraybuffer' });
    const buffer = Buffer.from(response.data, 'binary');
    return this.uploadToCloudinary(buffer, folder);
  }
}
