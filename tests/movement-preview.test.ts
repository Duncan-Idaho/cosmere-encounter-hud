import { describe, expect, it } from 'vitest';
import { previewDistances } from '../src/movement/preview';

const wp = (action: string | undefined, cost: number) => ({ action, cost });

describe('distance du glissement par mode', () => {
  it('ignore l’origine et additionne les coûts du trajet trouvé, par mode', () => {
    const planned = {
      foundPath: [wp('walk', 0), wp('walk', 5), wp('fly', 10), wp('walk', 5)],
      unreachableWaypoints: [wp('walk', 100)],
    };

    expect(previewDistances(planned, 'walk')).toEqual({ walk: 10, fly: 10 });
  });

  it('prend le mode du jeton quand le point n’en porte pas', () => {
    expect(previewDistances({ foundPath: [wp('walk', 0), wp(undefined, 15)] }, 'fly')).toEqual({
      fly: 15,
    });
  });

  it('ne garde que les coûts finis et positifs ; rien sans glissement', () => {
    expect(
      previewDistances({ foundPath: [wp('walk', 0), wp('walk', NaN), wp('walk', -5)] }, 'walk'),
    ).toEqual({});
    expect(previewDistances(undefined, 'walk')).toEqual({});
  });
});
