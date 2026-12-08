import { Request, Response } from 'express';
import { ZonaService } from '../services/zona.service.js';
import { ZonaDTO } from '../dtos/direccion/zona.dto.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export class ZonaController {
  constructor(private service: ZonaService) {}

  getAll = asyncHandler(async (req: Request, res: Response) => {
    const zonas = await this.service.getAll();
    res.json(zonas);
  });

  getById = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const zona = await this.service.getById(Number(id));
    if (!zona) {
      return res.status(404).json({ message: 'Zona no encontrada' });
    }
    res.json(zona);
  });

  create = asyncHandler(async (req: Request, res: Response) => {
    const zonaDto: ZonaDTO = req.body;

    if (!zonaDto) {
      return res.status(400).json({ message: 'Zona no proporcionada' });
    }

    const zona = await this.service.create(zonaDto);
    res.status(201).json(zona);
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const idNum = Number(req.params.id);
    if (!req.params.id || isNaN(idNum)) {
      return res.status(400).json({ message: 'Id de zona inválido' });
    }
    const zona = await this.service.update(idNum, req.body);
    res.json(zona);
  });

  delete = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    await this.service.delete(Number(id));
    res.status(204).send();
  });
}
