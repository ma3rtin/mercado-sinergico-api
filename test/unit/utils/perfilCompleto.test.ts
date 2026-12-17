jest.mock("../../../src/prisma/client", () => {
  const mockUsuarioFindUnique = jest.fn();
  return {
    prisma: {
      usuario: {
        findUnique: mockUsuarioFindUnique,
      },
    },
    __mocks: {
      mockUsuarioFindUnique,
    },
  };
});

import {
  asegurarPerfilCompleto,
  CODIGO_PERFIL_INCOMPLETO,
  esPerfilCompleto,
} from "../../../src/utils/perfilCompleto";

describe("perfilCompleto", () => {
  const perfilValido = {
    telefono: "1155551234",
    fecha_nac: new Date("1995-05-10"),
    direccion: {
      localidadId: 3,
      calle: "Av. Rivadavia",
      numero: 1234,
    },
  };

  let mocks: Record<string, jest.Mock>;

  beforeEach(() => {
    jest.clearAllMocks();
    mocks = require("../../../src/prisma/client").__mocks;
  });

  describe("esPerfilCompleto", () => {
    it("retorna true cuando tiene teléfono (>= 8), fecha_nac y dirección válida", () => {
      expect(esPerfilCompleto(perfilValido)).toBe(true);
    });

    it.each([
      ["usuario null", null],
      ["teléfono vacío", { ...perfilValido, telefono: "" }],
      ["teléfono corto (< 8 chars)", { ...perfilValido, telefono: "1234567" }],
      ["sin fecha_nac", { ...perfilValido, fecha_nac: null }],
      ["fecha_nac inválida", { ...perfilValido, fecha_nac: new Date("invalid") }],
      ["sin dirección", { ...perfilValido, direccion: null }],
      ["calle vacía", { ...perfilValido, direccion: { ...perfilValido.direccion, calle: "   " } }],
      ["número 0", { ...perfilValido, direccion: { ...perfilValido.direccion, numero: 0 } }],
      ["localidadId ausente", { ...perfilValido, direccion: { ...perfilValido.direccion, localidadId: null } }],
    ])("retorna false cuando %s", (_label, usuario) => {
      expect(esPerfilCompleto(usuario)).toBe(false);
    });
  });

  describe("asegurarPerfilCompleto", () => {
    it("resuelve sin error cuando el usuario tiene el perfil completo", async () => {
      mocks.mockUsuarioFindUnique.mockResolvedValue(perfilValido);

      await expect(asegurarPerfilCompleto(10)).resolves.toBeUndefined();
      expect(mocks.mockUsuarioFindUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 10 } })
      );
    });

    it("lanza CustomError 422 con código PERFIL_INCOMPLETO cuando falta dirección", async () => {
      mocks.mockUsuarioFindUnique.mockResolvedValue({
        ...perfilValido,
        direccion: null,
      });

      await expect(asegurarPerfilCompleto(10)).rejects.toMatchObject({
        status: 422,
        code: CODIGO_PERFIL_INCOMPLETO,
      });
    });
  });
});
