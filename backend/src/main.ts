import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as Sentry from '@sentry/node';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { existsSync } from 'fs';
import { join } from 'path';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { PinoLoggerService } from './common/logger';
import { corsOrigins } from './common/cors-origins';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new PinoLoggerService('spg'),
  });
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  // Sentry — env-gated, staging + prod only (no DSN = off).
  const sentryDsn = config.get<string>('app.sentryDsn') ?? '';
  if (sentryDsn) {
    Sentry.init({ dsn: sentryDsn, environment: config.get<string>('app.env') });
    logger.log('Sentry enabled');
  }

  app.setGlobalPrefix('api/v1');
  app.useWebSocketAdapter(new IoAdapter(app));
  // Admin panel at /admin: the Vite-built React panel (admin/dist) when
  // present, else the Phase 0 static login page. On the app domain the
  // same build is copied into the Flutter web output (aurem-deploy.yml),
  // because only /api reaches this backend there.
  const adminDist = join(__dirname, '..', 'admin', 'dist');
  const adminStatic = join(__dirname, '..', 'admin', 'static');
  if (existsSync(join(adminDist, 'index.html'))) {
    app.useStaticAssets(adminDist, { prefix: '/admin' });
    logger.log('Admin panel served at /admin');
  } else if (existsSync(join(adminStatic, 'login.html'))) {
    app.useStaticAssets(adminStatic, { prefix: '/admin' });
    logger.log('Admin login served at /admin/login.html');
  }
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor(), new TransformInterceptor());
  app.enableCors({
    origin: [
      ...corsOrigins(config.get<string>('app.appUrl')),
      ...(config.get<string>('app.adminUrl')
        ? [config.get<string>('app.adminUrl')]
        : []),
    ],
    credentials: true,
  });

  const port = config.get<number>('app.port') ?? 3000;
await app.listen(port);
logger.log(`SPG Hospitality backend listening on port ${port}`);
logger.log(`PWA: ${config.get<string>('app.appUrl')} — API: ${config.get<string>('app.apiUrl')}`);
}

void bootstrap();