'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, padding: '2rem', fontFamily: 'system-ui, sans-serif' }}>
        <main>
          <h1>Algo deu errado</h1>
          <p>O aplicativo encontrou um problema. Tente recarregar a pagina.</p>
          <button type="button" onClick={() => reset()}>
            Tentar de novo
          </button>
        </main>
      </body>
    </html>
  );
}
