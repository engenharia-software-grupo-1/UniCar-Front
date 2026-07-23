import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import MapaTrajeto from './MapaTrajeto.jsx';

const ORIGEM = { latitude: -7.2166, longitude: -35.9095, descricao: 'Bodocongó' };
const DESTINO = { latitude: -7.2138, longitude: -35.9092, descricao: 'UFCG' };

function respostaRota(coordenadas) {
  return {
    ok: true,
    json: async () => ({ routes: [{ geometry: { coordinates: coordenadas } }] }),
  };
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respostaRota([])));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MapaTrajeto', () => {
  it('mostra o aviso de coordenadas indisponíveis sem chamar a rede, quando origem/destino são inválidos', () => {
    render(<MapaTrajeto origem={null} destino={DESTINO} />);

    expect(screen.getByText('Coordenadas do trajeto não informadas.')).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('mostra o aviso quando a origem não tem latitude/longitude numéricas', () => {
    render(<MapaTrajeto origem={{ descricao: 'Sem coordenada' }} destino={DESTINO} />);

    expect(screen.getByText('Coordenadas do trajeto não informadas.')).toBeInTheDocument();
  });

  it('busca a rota no OSRM com origem e destino válidos', async () => {
    render(<MapaTrajeto origem={ORIGEM} destino={DESTINO} />);

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    const [url] = fetch.mock.calls[0];
    expect(url).toContain('router.project-osrm.org/route/v1/driving');
    expect(url).toContain(`${ORIGEM.longitude},${ORIGEM.latitude}`);
    expect(url).toContain(`${DESTINO.longitude},${DESTINO.latitude}`);
  });

  it('não refaz a busca quando o componente rerenderiza com um objeto novo mas as mesmas coordenadas', async () => {
    const { rerender } = render(<MapaTrajeto origem={ORIGEM} destino={DESTINO} />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    // Objetos novos (mesma forma de quem monta `{ ...coords, descricao }` a
    // cada render), mas os mesmos lat/lng.
    rerender(<MapaTrajeto origem={{ ...ORIGEM }} destino={{ ...DESTINO }} />);

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('refaz a busca quando as coordenadas realmente mudam', async () => {
    const { rerender } = render(<MapaTrajeto origem={ORIGEM} destino={DESTINO} />);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    rerender(<MapaTrajeto origem={{ latitude: -7.3, longitude: -36.0 }} destino={DESTINO} />);

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  });

  it('volta para linha reta quando a resposta do OSRM não tem geometria', async () => {
    fetch.mockResolvedValue(respostaRota(undefined));

    render(<MapaTrajeto origem={ORIGEM} destino={DESTINO} />);

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  });

  it('não quebra quando a busca da rota falha', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));

    render(<MapaTrajeto origem={ORIGEM} destino={DESTINO} />);

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  });

  it('não busca a rota quando a resposta do OSRM não é ok', async () => {
    fetch.mockResolvedValue({ ok: false, json: async () => ({}) });

    render(<MapaTrajeto origem={ORIGEM} destino={DESTINO} />);

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  });
});
