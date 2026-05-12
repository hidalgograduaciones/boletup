const form = document.getElementById('form');
const status = document.getElementById('status');
const player = document.getElementById('player');

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  status.textContent = 'Generando...';
  player.style.display = 'none';

  const formData = new FormData(form);

  try {
    const res = await fetch('/api/video', { method: 'POST', body: formData });
    const data = await res.json();

    if (!data.ok) {
      status.textContent = `Error: ${data.message || data.reason}`;
      return;
    }

    status.textContent = `Listo (${data.mode})`;
    player.src = data.videoUrl;
    player.style.display = 'block';
  } catch (error) {
    status.textContent = `Error: ${error.message}`;
  }
});
