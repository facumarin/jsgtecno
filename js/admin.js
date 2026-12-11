let usuarioActual = '';
let ordenesCache = [];

// Poblar selects y checklist dinámicamente desde TALLER_CONFIG (cero hardcodeo)
function inicializarControles() {
    const selTipo = document.getElementById('newTipo');
    selTipo.innerHTML = TALLER_CONFIG.tiposEquipo.map(t => `<option value="${t}">${t}</option>`).join('');

    const selFiltro = document.getElementById('filtroEstado');
    TALLER_CONFIG.estados.forEach(est => {
        selFiltro.innerHTML += `<option value="${est}">${est}</option>`;
    });

    const selEditEstado = document.getElementById('editEstado');
    selEditEstado.innerHTML = TALLER_CONFIG.estados.map(est => `<option value="${est}">${est}</option>`).join('');

    const chkGroup = document.getElementById('chkGroup');
    chkGroup.innerHTML = TALLER_CONFIG.checklistRecepcion.map(txt =>
        `<button type="button" class="chk-pill" data-txt="${txt}">${txt}</button>`
    ).join('');

    chkGroup.querySelectorAll('.chk-pill').forEach(btn => {
        btn.addEventListener('click', () => {
            btn.classList.toggle('active');
            const activos = Array.from(chkGroup.querySelectorAll('.chk-pill.active')).map(b => b.dataset.txt);
            document.getElementById('newAccesorios').value = activos.join('. ');
        });
    });
}

async function checkAuth() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session) {
        mostrarPanel(session.user);
    } else {
        document.getElementById('loginView').style.display = 'block';
        document.getElementById('panelView').style.display = 'none';
    }
}

function mostrarPanel(user) {
    usuarioActual = user.email ? user.email.split('@')[0] : 'Técnico';
    document.getElementById('techUserBadge').textContent = 'Técnico: ' + usuarioActual;
    document.getElementById('btnLogout').style.display = 'inline-flex';
    document.getElementById('loginView').style.display = 'none';
    document.getElementById('panelView').style.display = 'block';
    cargarOrdenes();
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPass').value;
    const errEl = document.getElementById('loginError');
    errEl.style.display = 'none';

    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
   
        if (error) {
        errEl.textContent = 'Error Supabase: ' + error.message;
        errEl.style.display = 'block';
        return;
    }

    mostrarPanel(data.user);
});

document.getElementById('btnLogout').addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    location.reload();
});

function comprimirImagen(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (ev) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const maxW = 1000;
                const scale = img.width > maxW ? maxW / img.width : 1;
                canvas.width = img.width * scale;
                canvas.height = img.height * scale;
                canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.75);
            };
            img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
    });
}

async function subirFotos(files, prefijo) {
    const urls = [];
    for (let i = 0; i < files.length; i++) {
        const blob = await comprimirImagen(files[i]);
        const nombre = `${prefijo}-${Date.now()}-${i}.jpg`;
        const { error } = await supabaseClient.storage.from(TALLER_CONFIG.bucketFotos).upload(nombre, blob, { contentType: 'image/jpeg' });
        if (!error) {
            const { data } = supabaseClient.storage.from(TALLER_CONFIG.bucketFotos).getPublicUrl(nombre);
            urls.push(data.publicUrl);
        }
    }
    return urls;
}

document.getElementById('newOrderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnCrearOrden');
    btn.textContent = 'Guardando...';
    btn.disabled = true;

    const files = document.getElementById('newFotos').files;
    const fotosUrls = files.length > 0 ? await subirFotos(files, 'ingreso') : [];
    const estadoInicial = TALLER_CONFIG.estados[0];

    const nueva = {
        recibido_por: usuarioActual,
        cliente_nombre: document.getElementById('newCliente').value.trim(),
        cliente_celular: document.getElementById('newCelular').value.trim(),
        equipo_tipo: document.getElementById('newTipo').value,
        equipo_modelo: document.getElementById('newModelo').value.trim(),
        accesorios_estado: document.getElementById('newAccesorios').value.trim() || 'Sin accesorios / Estado normal',
        solicitud_inicial: document.getElementById('newSolicitud').value.trim(),
        estado_actual: estadoInicial,
        senia_diagnostico: Number(document.getElementById('newSenia').value || 0),
        notas_internas: document.getElementById('newNotas').value.trim(),
        fotos_urls: fotosUrls
    };

    const { data, error } = await supabaseClient.from('ordenes').insert([nueva]).select().single();
    if (!error && data) {
        await supabaseClient.from('orden_historial').insert([{
            orden_id: data.id,
            usuario_responsable: usuarioActual,
            estado_nuevo: estadoInicial,
            detalle: `Equipo recibido en laboratorio (${nueva.accesorios_estado}).${nueva.senia_diagnostico > 0 ? ' Seña/Revisión abonada: $' + nueva.senia_diagnostico.toLocaleString('es-AR') : ''}`,
            visible_cliente: true
        }]);
        e.target.reset();
        document.querySelectorAll('#chkGroup .chk-pill').forEach(b => b.classList.remove('active'));
        await cargarOrdenes();
        abrirModalEditar(data.id);
    } else {
        alert('Error al crear orden: ' + (error?.message || 'Verificá permisos'));
    }

    btn.textContent = 'Registrar Orden';
    btn.disabled = false;
});
async function cargarOrdenes() {
    const { data, error } = await supabaseClient
        .from('ordenes')
        .select('*')
        .order('id', { ascending: false });
    if (!error && data) {
        ordenesCache = data;
        renderizarOrdenes();
    }
}

function renderizarOrdenes() {
    const filtro = document.getElementById('filtroEstado').value;
    const texto = document.getElementById('buscadorAdmin').value.trim().toLowerCase();
    const cont = document.getElementById('listaOrdenes');
    const estadosCerrados = TALLER_CONFIG.estados.slice(-2);

    const filtradas = ordenesCache.filter(o => {
        const pasaEstado = filtro === 'TODAS'
            ? true
            : filtro === 'ACTIVAS'
                ? !estadosCerrados.includes(o.estado_actual)
                : o.estado_actual === filtro;
        const pasaTexto = !texto ||
            o.codigo_orden.toLowerCase().includes(texto) ||
            o.cliente_nombre.toLowerCase().includes(texto) ||
            o.equipo_modelo.toLowerCase().includes(texto);
        return pasaEstado && pasaTexto;
    });

    if (filtradas.length === 0) {
        cont.innerHTML = '<p style="color:#94a3b8; font-size:0.9rem;">No hay órdenes que coincidan con el filtro.</p>';
        return;
    }

    cont.innerHTML = filtradas.map(o => `
        <div class="orden-row" onclick="abrirModalEditar(${o.id})">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <strong style="color:var(--mint);">${o.codigo_orden} • ${o.equipo_tipo} ${o.equipo_modelo}</strong>
                <span class="badge-exp" style="margin:0; font-size:0.74rem;">${o.estado_actual}</span>
            </div>
            <div style="font-size:0.84rem; color:#cbd5e1; margin-top:4px;">
                Cliente: <strong>${o.cliente_nombre}</strong> (${o.cliente_celular})
            </div>
            <div style="font-size:0.78rem; color:#94a3b8; margin-top:4px;">
                Recibió: ${o.recibido_por} • Total: $${Number(o.presupuesto_total || 0).toLocaleString('es-AR')}
            </div>
        </div>
    `).join('');
}

document.getElementById('filtroEstado').addEventListener('change', renderizarOrdenes);
document.getElementById('buscadorAdmin').addEventListener('input', renderizarOrdenes);

function abrirModalEditar(id) {
    const o = ordenesCache.find(item => item.id === id);
    if (!o) return;

    document.getElementById('editId').value = o.id;
    document.getElementById('modalTitle').textContent = `Gestionar ${o.codigo_orden} — ${o.cliente_nombre}`;
    document.getElementById('modalCodigoLabel').textContent = `${o.codigo_orden} (Clave cliente: ${o.cliente_ultimos4})`;
    document.getElementById('editEstado').value = o.estado_actual;
    document.getElementById('editPresupuesto').value = o.presupuesto_total || 0;
    document.getElementById('editSenia').value = o.senia_diagnostico || 0;
    document.getElementById('editCosto').value = o.costo_repuestos || 0;
    document.getElementById('editAcordado').value = o.trabajo_acordado || '';
    document.getElementById('editInforme').value = o.informe_tecnico || '';
    document.getElementById('editNotas').value = o.notas_internas || '';
    document.getElementById('editMovimiento').value = '';
    document.getElementById('editVisibleCliente').checked = true;

    const urlSeg = `${TALLER_CONFIG.urlPublicaSeguimiento}?orden=${encodeURIComponent(o.codigo_orden)}&c=${encodeURIComponent(o.cliente_ultimos4)}`;
    document.getElementById('modalQrImg').src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(urlSeg)}`;

    const celLimpio = o.cliente_celular.replace(/\D/g, '');
    const msgWa = encodeURIComponent(`Hola ${o.cliente_nombre}, te escribimos de JSG Tecno. El estado de tu equipo (${o.equipo_modelo} - Orden ${o.codigo_orden}) es: *${o.estado_actual}*.\n\nPodés ver el detalle técnico y presupuesto acá:\n${urlSeg}`);
    document.getElementById('modalWaBtn').href = `https://wa.me/${celLimpio}?text=${msgWa}`;

    document.getElementById('editModal').style.display = 'flex';
}

document.getElementById('btnCloseModal').addEventListener('click', () => {
    document.getElementById('editModal').style.display = 'none';
});

document.getElementById('editOrderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = Number(document.getElementById('editId').value);
    const oActual = ordenesCache.find(item => item.id === id);
    const btn = document.getElementById('btnGuardarEdit');
    btn.textContent = 'Guardando...';
    btn.disabled = true;

    const files = document.getElementById('editFotos').files;
    const nuevasFotos = files.length > 0 ? await subirFotos(files, oActual.codigo_orden) : [];
    const todasFotos = [...(oActual.fotos_urls || []), ...nuevasFotos];

    const estadoNuevo = document.getElementById('editEstado').value;
    const updates = {
        estado_actual: estadoNuevo,
        presupuesto_total: Number(document.getElementById('editPresupuesto').value || 0),
        senia_diagnostico: Number(document.getElementById('editSenia').value || 0),
        costo_repuestos: Number(document.getElementById('editCosto').value || 0),
        trabajo_acordado: document.getElementById('editAcordado').value.trim(),
        informe_tecnico: document.getElementById('editInforme').value.trim(),
        notas_internas: document.getElementById('editNotas').value.trim(),
        fotos_urls: todasFotos,
        ultima_actualizacion: new Date().toISOString()
    };

    const { error } = await supabaseClient.from('ordenes').update(updates).eq('id', id);
    if (!error) {
        await supabaseClient.from('orden_historial').insert([{
            orden_id: id,
            usuario_responsable: usuarioActual,
            estado_nuevo: estadoNuevo,
            detalle: document.getElementById('editMovimiento').value.trim(),
            visible_cliente: document.getElementById('editVisibleCliente').checked
        }]);
        document.getElementById('editModal').style.display = 'none';
        await cargarOrdenes();
    } else {
        alert('Error al actualizar: ' + error.message);
    }

    btn.textContent = 'Guardar Cambios';
    btn.disabled = false;
});

inicializarControles();
checkAuth();
