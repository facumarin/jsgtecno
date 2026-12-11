lucide.createIcons();

const PASOS = ['Ingresado', 'En diagnóstico', 'Presupuesto enviado', 'En reparación', 'Listo para retirar'];

async function buscarOrden(codigo, ultimos4) {
    const errorEl = document.getElementById('errorMsg');
    const resultEl = document.getElementById('resultCard');
    const btn = document.getElementById('btnBuscar');

    errorEl.style.display = 'none';
    resultEl.style.display = 'none';
    btn.textContent = 'Buscando...';

    const { data, error } = await supabaseClient.rpc('consultar_orden', {
        p_codigo: codigo,
        p_ultimos4: ultimos4
    });

    btn.textContent = 'Consultar';

    if (error || !data) {
        errorEl.style.display = 'block';
        return;
    }

    document.getElementById('resCodigo').textContent = data.codigo_orden;
    document.getElementById('resEquipo').textContent = data.equipo_tipo + ' — ' + data.equipo_modelo;
    document.getElementById('resCliente').textContent = 'Cliente: ' + data.cliente_nombre; // + ' • Recibido por: ' + data.recibido_por;
    document.getElementById('resAccesorios').textContent = data.accesorios_estado;
    document.getElementById('resSolicitud').textContent = data.solicitud_inicial;
    document.getElementById('resInforme').textContent = data.informe_tecnico;

    if (data.trabajo_acordado && data.trabajo_acordado.trim() !== '') {
        document.getElementById('boxAcordado').style.display = 'block';
        document.getElementById('resAcordado').textContent = data.trabajo_acordado;
    } else {
        document.getElementById('boxAcordado').style.display = 'none';
    }

    const total = Number(data.presupuesto_total || 0);
    const senia = Number(data.senia_diagnostico || 0);
    const saldo = Math.max(0, total - senia);

    document.getElementById('resPresupuesto').textContent = total > 0
        ? '$ ' + saldo.toLocaleString('es-AR') + ' (Total: $' + total.toLocaleString('es-AR') + ')'
        : 'A confirmar';
    document.getElementById('resSenia').textContent = senia > 0
        ? 'Seña / Revisión abonada: $ ' + senia.toLocaleString('es-AR')
        : '';

    const estadoNorm = data.estado_actual === 'Entregado' ? 'Listo para retirar' : data.estado_actual;
    const idxActual = PASOS.indexOf(estadoNorm);
    document.querySelectorAll('#stepsBar .step-item').forEach((el, idx) => {
        el.classList.remove('done', 'current');
        if (idxActual >= 0 && idx < idxActual) el.classList.add('done');
        if (idx === idxActual) el.classList.add('current');
    });

    const fotosEl = document.getElementById('resFotos');
    fotosEl.innerHTML = '';
    if (data.fotos_urls && data.fotos_urls.length > 0) {
        document.getElementById('boxFotos').style.display = 'block';
        data.fotos_urls.forEach(url => {
            const a = document.createElement('a');
            a.href = url;
            a.target = '_blank';
            a.innerHTML = '<img src="' + url + '" alt="Evidencia" style="border-radius: 8px; border: 1px solid var(--navy-border); height: 110px; width: 100%; object-fit: cover;">';
            fotosEl.appendChild(a);
        });
    } else {
        document.getElementById('boxFotos').style.display = 'none';
    }

    const histEl = document.getElementById('resHistorial');
    histEl.innerHTML = '';
    (data.historial || []).forEach(h => {
        const fecha = new Date(h.fecha_hora).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
        histEl.innerHTML += '<div class="timeline-item"><small>' + fecha + ' hs — <strong>' + h.estado_nuevo + '</strong> </small><p>' + h.detalle + '</p></div>';
    });

    const txtWa = encodeURIComponent('Hola JSG Tecno, consulto por mi orden ' + data.codigo_orden + ' (' + data.equipo_modelo + ').');
    document.getElementById('waConsultBtn').href = 'https://wa.me' + txtWa;

    resultEl.style.display = 'block';
}

document.getElementById('trackForm').addEventListener('submit', (e) => {
    e.preventDefault();
    buscarOrden(document.getElementById('ordenInput').value, document.getElementById('celInput').value);
});

const params = new URLSearchParams(window.location.search);
if (params.get('orden') && params.get('c')) {
    document.getElementById('ordenInput').value = params.get('orden');
    document.getElementById('celInput').value = params.get('c');
    buscarOrden(params.get('orden'), params.get('c'));
}
