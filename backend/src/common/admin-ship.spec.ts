import { readFileSync } from 'fs';
import { join } from 'path';

// Dec 24 regression, root cause proven on the VPS: /admin shipped the
// Flutter home through PR #8/#9/#10 because the project's dashboard
// build_command override (flutter-only, set long before the admin
// panel existed) silently wins over aurem-deploy.yml in the deployer
// (projects.py: override > yml > default). The override must be
// exactly `npm run build`; these tests pin what that single-source
// build must contain so it can never regress to flutter-only.
// Second proven cause: admin `npm ci` without --include=dev under
// NODE_ENV=production skips @types/react/typescript/vite (all
// devDependencies), so tsc fails with JSX.IntrinsicElements errors
// and admin/dist is never produced — while the backend start
// command's `;` masked the failure and the deploy stayed green.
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

  it('app npm build keeps the flutter invocation the old override used', () => {
    const pkg = JSON.parse(
      readFileSync(join(root, 'app', 'package.json'), 'utf8'),
    );
    // Same flutter path fallback + API dart-define as the proven live
    // build, so switching the override to `npm run build` changes
    // nothing about the Flutter app itself.
    expect(pkg.scripts.build).toContain('$HOME/flutter/bin/flutter');
    expect(pkg.scripts.build).toContain(
      '--dart-define=API_BASE_URL=https://spg.deploy.auremcto.com/api/v1',
    );
  });

  it('admin install includes devDependencies in both build routes', () => {
    const app = JSON.parse(
      readFileSync(join(root, 'app', 'package.json'), 'utf8'),
    );
    const backend = JSON.parse(
      readFileSync(join(root, 'backend', 'package.json'), 'utf8'),
    );
    expect(app.scripts.build).toContain('npm ci --include=dev');
    expect(backend.scripts.build).toContain('npm ci --include=dev');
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
    // Backend start must install devDependencies too: nest build
    // needs @nestjs/cli/typescript under NODE_ENV=production.
    expect(yml).toContain('start: npm ci --include=dev');
  });
});
