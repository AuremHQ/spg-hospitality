import { readFileSync } from 'fs';
import { join } from 'path';

// Dec 24 regression: /admin shipped the Flutter home because the admin
// copy lived only in aurem-deploy.yml's build command, which a dashboard
// build_command override (npm run build) skipped. Both build routes must
// build the admin panel and fail loudly if it is missing.
const root = join(__dirname, '..', '..', '..');

describe('admin panel ships with every build route', () => {
  it('app npm build builds admin, copies it, and verifies index.html', () => {
    const pkg = JSON.parse(
      readFileSync(join(root, 'app', 'package.json'), 'utf8'),
    );
    expect(pkg.scripts.build).toContain('backend/admin');
    expect(pkg.scripts.build).toContain('build/web/admin');
    expect(pkg.scripts.build).toContain(
      'test -f ../../app/build/web/admin/index.html',
    );
  });

  it('backend npm build builds admin/dist and verifies index.html', () => {
    const pkg = JSON.parse(
      readFileSync(join(root, 'backend', 'package.json'), 'utf8'),
    );
    expect(pkg.scripts.build).toContain('cd admin');
    expect(pkg.scripts.build).toContain('test -f dist/index.html');
  });

  it('deploy yml delegates to the single-source npm build', () => {
    const yml = readFileSync(join(root, 'aurem-deploy.yml'), 'utf8');
    expect(yml).toContain('build: npm run build');
    expect(yml).toContain('backend/admin');
  });
});
