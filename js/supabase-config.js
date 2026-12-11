const SUPABASE_URL = 'https://rfepxxcgljyjlsoyhhba.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_w1jzFhwQOZ2UYxG7IKwemw_xJ-iK8rO';

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Configuración centralizada del taller (todo editable desde un solo lugar)
const TALLER_CONFIG = {
    bucketFotos: 'evidencia-ordenes',
    whatsappTaller: '5491158235167',
    urlPublicaSeguimiento: window.location.origin + '/seguimiento.html',

    estados: [
        'Ingresado',
        'En diagnóstico',
        'Presupuesto enviado',
        'En reparación',
        'Listo para retirar',
        'Entregado',
        'No aprobado / Sin reparación'
    ],
    tiposEquipo: [
        'Notebook',
        'PC Escritorio',
        'Consola',
        'Placa / Electrónica',
        'TV / Audio',
        'Celular / Tablet',
        'CCTV / Redes',
        'Otro'
    ],
    checklistRecepcion: [
        'Con cargador/fuente',
        'Sin cargador',
        'Con control remoto',
        'Con bolso/funda',
        'Rayones leves de uso',
        'Faltan tornillos',
        'Ingresa sin encender'
    ]
};