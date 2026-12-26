import { moveItem, orderRows, placementsFrom } from '@/domain/routine-order';

const folders = [{ id: 'f1', name: 'Plan 1' }, { id: 'f2', name: 'Plan 2' }];
const r = (id: string, folderId: string | null) => ({ id, name: id, folderId });

describe('Routinen ordnen', () => {
  it('Liste zeigt Ordner mit Routinen und zuletzt „Ohne Ordner“', () => {
    const rows = orderRows(folders, [r('a', 'f2'), r('b', 'f1'), r('c', null), r('d', 'gelöscht')]);
    expect(rows.map((x) => x.id)).toEqual(['f1', 'b', 'f2', 'a', null, 'c', 'd']);
    expect(orderRows([], [r('a', null)])).toHaveLength(1);
  });
  it('Verschieben über eine Ordnerzeile wechselt den Ordner', () => {
    const rows = orderRows(folders, [r('a', 'f1'), r('b', 'f1'), r('c', 'f2')]);
    expect(placementsFrom(moveItem(rows, 1, 4))).toEqual([{ id: 'b', folderId: 'f1' }, { id: 'c', folderId: 'f2' }, { id: 'a', folderId: 'f2' }]);
  });
  it('ganz nach oben gezogen landet im ersten Ordner', () => {
    const rows = orderRows(folders, [r('a', 'f1'), r('b', null)]);
    expect(placementsFrom(moveItem(rows, 4, 0))[0]).toEqual({ id: 'b', folderId: 'f1' });
  });
  it('ohne Änderung bleiben Ordner und Reihenfolge gleich', () => {
    const list = [r('a', 'f1'), r('b', 'f2'), r('c', null)];
    expect(placementsFrom(orderRows(folders, list))).toEqual(list.map(({ id, folderId }) => ({ id, folderId })));
    expect(moveItem([1, 2, 3], 0, 99)).toEqual([2, 3, 1]);
  });
});
