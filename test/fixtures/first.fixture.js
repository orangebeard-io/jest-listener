describe('outer', () => {
  describe('inner', () => {
    it('passes', () => {});
  });
  it('fails', () => {
    expect('actual').toBe('expected');
  });
  it.skip('is skipped', () => {});
});
