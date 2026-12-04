
        // 1. Asistente de consulta rapida WhatsApp
        let selectedTopic = "Reparación / Upgrade de PC o Notebook";
        document.querySelectorAll('#chipGroup .chip').forEach(chip => {
            chip.addEventListener('click', () => {
                document.querySelectorAll('#chipGroup .chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                selectedTopic = chip.dataset.topic;
            });
        });

        document.getElementById('sendWaBtn').addEventListener('click', () => {
            const detail = document.getElementById('quoteDetail').value.trim();
            let msg = `Hola, vi la web de JSG Tecno. Me interesa consultar por: *${selectedTopic}*.`;
            if (detail) msg += `
Detalle: ${detail}`;
            window.open(`https://wa.me/5491158235167?text=${encodeURIComponent(msg)}`, '_blank');
        });

        // 2. Filtro de servicios
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const filter = btn.dataset.filter;
                document.querySelectorAll('.srv-card').forEach(card => {
                    if (filter === 'all' || card.dataset.cat === filter) {
                        card.classList.remove('hidden');
                    } else {
                        card.classList.add('hidden');
                    }
                });
            });
        });

        // 3. Comparador Antes / Despues interactivo
        const baSlider = document.getElementById('baSlider');
        const baAfter = document.getElementById('baAfter');
        const baDivider = document.getElementById('baDivider');
        if (baSlider) {
            baSlider.addEventListener('input', (e) => {
                const val = e.target.value;
                baAfter.style.clipPath = `inset(0 0 0 ${val}%)`;
                baDivider.style.left = `${val}%`;
            });
        }

        // 4. Acordeon FAQ
        document.querySelectorAll('.faq-q').forEach(btn => {
            btn.addEventListener('click', () => {
                btn.parentElement.classList.toggle('open');
            });
        });

        // 5. Lightbox para ampliar fotos
        function openLightbox(src) {
            document.getElementById('lightboxImg').src = src;
            document.getElementById('lightbox').classList.add('open');
        }
        function closeLightbox() {
            document.getElementById('lightbox').classList.remove('open');
        }
    