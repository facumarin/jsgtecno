import crypto from "node:crypto";

const BASE = "https://api.bcra.gob.ar";

const HEADERS_BCRA = {
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "es-AR,es;q=0.9,en;q=0.8",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Cache-Control": "no-cache"
};

function claveValida(recibida, esperada) {
  const a = Buffer.from(String(recibida || ""), "utf8");
  const b = Buffer.from(String(esperada || ""), "utf8");
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function consultarJson(url) {
  const respuesta = await fetch(url, { headers: HEADERS_BCRA });

  if (respuesta.status === 404) {
    return { sinRegistros: true, data: null };
  }

  const texto = await respuesta.text();

  if (!respuesta.ok) {
    throw new Error(`HTTP ${respuesta.status}: ${texto.slice(0, 200)}`);
  }

  try {
    return { sinRegistros: false, data: JSON.parse(texto) };
  } catch {
    throw new Error(`No devolvió JSON (status ${respuesta.status}): ${texto.slice(0, 200)}`);
  }
}

export async function handler(event) {
  const headers = event.headers || {};
  const clave = headers["x-clave"] || headers["X-Clave"] || "";

  if (!claveValida(clave, process.env.CLAVE_TALLER)) {
    return responder(401, { error: "Clave incorrecta." });
  }

  const params = event.queryStringParameters || {};
  const tipo = params.tipo;

  try {
    if (tipo === "entidades") {
      const res = await consultarJson(`${BASE}/cheques/v1.0/entidades`);
      return responder(200, res);
    }

    if (tipo === "cheque") {
      const entidad = (params.entidad || "").replace(/\D/g, "");
      const numero = (params.numero || "").replace(/\D/g, "");
      if (!entidad || !numero) {
        return responder(400, { error: "Faltan código de banco o número de cheque." });
      }
      const res = await consultarJson(
        `${BASE}/cheques/v1.0/denunciados/${entidad}/${numero}`
      );
      return responder(200, res);
    }

    if (tipo === "cuit") {
      const cuit = (params.cuit || "").replace(/\D/g, "");
      if (cuit.length !== 11) {
        return responder(400, { error: "El CUIT/CUIL/CDI debe tener 11 dígitos." });
      }

      const [resDeudas, resRechazados] = await Promise.allSettled([
        consultarJson(`${BASE}/centraldedeudores/v1.0/Deudas/${cuit}`),
        consultarJson(`${BASE}/centraldedeudores/v1.0/Deudas/ChequesRechazados/${cuit}`)
      ]);

      const deudas =
        resDeudas.status === "fulfilled"
          ? resDeudas.value
          : {
              sinRegistros: true,
              data: null,
              errorConsulta: resDeudas.reason?.message || "Error al consultar deudas"
            };

      const rechazados =
        resRechazados.status === "fulfilled"
          ? resRechazados.value
          : {
              sinRegistros: true,
              data: null,
              errorConsulta: resRechazados.reason?.message || "Error al consultar cheques rechazados"
            };

      return responder(200, { deudas, rechazados });
    }

    return responder(400, { error: "Tipo de consulta inválido." });
  } catch (err) {
    return responder(502, {
      error: "No se pudo consultar al BCRA en este momento.",
      detalle: err.message
    });
  }
}

function responder(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body)
  };
}
