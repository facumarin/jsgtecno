const API = "/.netlify/functions/bcra";

const form = document.getElementById("form-consulta");
const inputClave = document.getElementById("clave");
const selectBanco = document.getElementById("banco");
const inputCuit = document.getElementById("cuit");
const inputCheque = document.getElementById("cheque");
const btnConsultar = document.getElementById("btn-consultar");
const panelResultado = document.getElementById("resultado");

inputClave.value = localStorage.getItem("bcra_clave") || "";

function headersAuth() {
  return { "x-clave": inputClave.value };
}

function escaparHtml(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function leerJsonSeguro(respuesta) {
  const texto = await respuesta.text();
  try {
    return JSON.parse(texto);
  } catch {
    throw new Error(
      `El servidor de consultas no respondió (HTTP ${respuesta.status}). Verificá que esté corriendo Netlify y volvé a intentar.`
    );
  }
}

async function cargarBancos() {
  if (!inputClave.value) {
    selectBanco.innerHTML = '<option value="">Ingresá la clave para cargar bancos</option>';
    return;
  }

  try {
    const res = await fetch(`${API}?tipo=entidades`, { headers: headersAuth() });
    if (res.status === 401) {
      selectBanco.innerHTML = '<option value="">Clave incorrecta</option>';
      return;
    }
    const payload = await leerJsonSeguro(res);
    const lista = payload?.data?.results || [];

    selectBanco.innerHTML = '<option value="">Seleccionar banco...</option>';
    lista.forEach((entidad) => {
      const opt = document.createElement("option");
      opt.value = entidad.codigoEntidad;
      opt.textContent = `${entidad.codigoEntidad} - ${entidad.denominacion}`;
      selectBanco.appendChild(opt);
    });
  } catch {
    selectBanco.innerHTML = '<option value="">No se pudo cargar la lista de bancos</option>';
  }
}

function evaluarSemaforo({ chequeDenunciado, peorSituacion, cantRechazados }) {
  if (chequeDenunciado) {
    return {
      clase: "rojo",
      titulo: "ROJO: Cheque denunciado",
      mensaje: "Figura como extraviado, sustraído o adulterado en el BCRA. No recibir."
    };
  }

  if (peorSituacion >= 3 || cantRechazados > 0) {
    return {
      clase: "rojo",
      titulo: "ROJO: Riesgo alto en BCRA",
      mensaje: "Registra situación 3 o peor, o cheques rechazados. Pedir informe completo antes de aceptar."
    };
  }

  if (peorSituacion === 2) {
    return {
      clase: "amarillo",
      titulo: "AMARILLO: Revisar con cuidado",
      mensaje: "Presenta atrasos leves (situación 2). Si el monto es alto, conviene validar en un buró."
    };
  }

  return {
    clase: "verde",
    titulo: "VERDE: Sin alertas graves en BCRA",
    mensaje: "No registra denuncias ni atrasos importantes en la última publicación oficial."
  };
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const clave = inputClave.value;
  const cuit = inputCuit.value.replace(/\D/g, "");
  const entidad = selectBanco.value.trim();
  const numero = inputCheque.value.replace(/\D/g, "");
  const tieneCuit = cuit.length === 11;
  const tieneCheque = Boolean(entidad && numero);

  if (!clave) {
    mostrarError("Ingresá la clave de acceso.");
    return;
  }

  if (!cuit && !tieneCheque) {
    mostrarError("Ingresá un CUIT/CUIL/CDI de 11 dígitos, o bien banco y número de cheque.");
    return;
  }

  if (cuit && !tieneCuit) {
    mostrarError("El CUIT, CUIL o CDI debe tener 11 dígitos.");
    return;
  }

  if ((entidad && !numero) || (!entidad && numero)) {
    mostrarError("Para verificar un cheque, completá tanto el banco como el número.");
    return;
  }

  btnConsultar.disabled = true;
  btnConsultar.textContent = "Consultando BCRA...";
  panelResultado.classList.add("oculto");

  try {
    let datosCuit = null;
    let datosCheque = null;
    const pedidos = [];

    if (tieneCuit) {
      pedidos.push(
        fetch(`${API}?tipo=cuit&cuit=${encodeURIComponent(cuit)}`, {
          headers: headersAuth()
        }).then(async (res) => {
          const json = await leerJsonSeguro(res);
          if (res.status === 401) throw new Error("Clave incorrecta.");
          if (!res.ok) {
            throw new Error(
              [json.error, json.detalle].filter(Boolean).join(" — ") ||
                "Error al consultar CUIT."
            );
          }
          datosCuit = json;
        })
      );
    }

    if (tieneCheque) {
      pedidos.push(
        fetch(
          `${API}?tipo=cheque&entidad=${encodeURIComponent(entidad)}&numero=${encodeURIComponent(numero)}`,
          { headers: headersAuth() }
        ).then(async (res) => {
          const json = await leerJsonSeguro(res);
          if (res.status === 401) throw new Error("Clave incorrecta.");
          if (!res.ok) {
            throw new Error(
              [json.error, json.detalle].filter(Boolean).join(" — ") ||
                "Error al consultar cheque."
            );
          }
          datosCheque = json;
        })
      );
    }

    await Promise.all(pedidos);

    localStorage.setItem("bcra_clave", clave);
    if (selectBanco.options.length <= 1) {
      cargarBancos();
    }

    renderizarResultado(datosCuit, datosCheque);
  } catch (err) {
    mostrarError(err.message || "Error de conexión con el BCRA.");
  } finally {
    btnConsultar.disabled = false;
    btnConsultar.textContent = "Consultar estado";
  }
});

function mostrarError(mensaje) {
  panelResultado.classList.remove("oculto");
  panelResultado.innerHTML = `
    <div class="semaforo amarillo">
      <h2>No se pudo completar la consulta</h2>
      <p>${escaparHtml(mensaje)}</p>
    </div>
  `;
}

function renderizarResultado(datosCuit, datosCheque) {
  const errorDeudas = datosCuit?.deudas?.errorConsulta;
  const errorRechazados = datosCuit?.rechazados?.errorConsulta;

  const resultadoDeuda = datosCuit?.deudas?.data?.results;
  const periodos = resultadoDeuda?.periodos || [];
  const entidadesDeuda = periodos[0]?.entidades || [];
  const peorSituacion = entidadesDeuda.reduce(
    (max, item) => Math.max(max, Number(item.situacion) || 0),
    0
  );

  const causales = datosCuit?.rechazados?.data?.results?.causales || [];
  const chequesRechazados = causales.flatMap((c) =>
    (c.entidades || []).flatMap((ent) =>
      (ent.detalle || []).map((d) => ({ ...d, causal: c.causal }))
    )
  );

  const infoCheque = datosCheque?.data?.results;
  const chequeDenunciado = Boolean(infoCheque?.denunciado);

  let estado = evaluarSemaforo({
    chequeDenunciado,
    peorSituacion,
    cantRechazados: chequesRechazados.length
  });

  if (datosCuit && estado.clase === "verde" && (errorDeudas || errorRechazados)) {
    estado = {
      clase: "amarillo",
      titulo: "AMARILLO: Consulta incompleta (BCRA en mantenimiento)",
      mensaje: "Una o más bases del BCRA no respondieron. No tomar este resultado como cliente sin deudas."
    };
  }

  const htmlCheque = datosCheque
    ? `<div class="tarjeta">
         <h3>Cheque consultado</h3>
         <p>${
           chequeDenunciado
             ? `DENUNCIADO (${escaparHtml(infoCheque?.detalleDenuncia?.motivo || "ver detalle en BCRA")})`
             : "No figura como denunciado en el BCRA."
         }</p>
       </div>`
    : "";

  const htmlCuit = datosCuit
    ? `<div class="tarjeta">
         <h3>${escaparHtml(resultadoDeuda?.denominacion || "Situación crediticia (BCRA)")}</h3>
         ${
           errorDeudas
             ? `<p>No disponible ahora (${escaparHtml(errorDeudas)}).</p>`
             : entidadesDeuda.length
               ? `<ul class="lista">${entidadesDeuda
                   .map(
                     (e) =>
                       `<li><strong>${escaparHtml(e.entidad)}</strong> — Situación ${escaparHtml(
                         e.situacion
                       )} — Monto informado: $${escaparHtml(e.monto)} mil</li>`
                   )
                   .join("")}</ul>`
               : `<p>Sin deudas informadas en el último período del BCRA.</p>`
         }
       </div>
       <div class="tarjeta">
         <h3>Cheques rechazados (${chequesRechazados.length})</h3>
         ${
           errorRechazados
             ? `<p>No disponible ahora (${escaparHtml(errorRechazados)}).</p>`
             : chequesRechazados.length
               ? `<ul class="lista">${chequesRechazados
                   .map(
                     (ch) =>
                       `<li>Cheque <strong>${escaparHtml(ch.nroCheque)}</strong> (${escaparHtml(
                         ch.fechaRechazo
                       )}) — $${escaparHtml(ch.monto)} — Causal: ${escaparHtml(ch.causal)}</li>`
                   )
                   .join("")}</ul>`
               : `<p>Sin cheques rechazados informados.</p>`
         }
       </div>`
    : "";

  panelResultado.classList.remove("oculto");
  panelResultado.innerHTML = `
    <div class="semaforo ${estado.clase}">
      <h2>${escaparHtml(estado.titulo)}</h2>
      <p>${escaparHtml(estado.mensaje)}</p>
    </div>
    ${htmlCheque}
    ${htmlCuit}
  `;
}

cargarBancos();
