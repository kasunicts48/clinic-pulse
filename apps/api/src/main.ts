import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { createServer } from 'node:net';
import { AppModule } from './app.module';

const logger = new Logger('Bootstrap');

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => {
      resolve(false);
    });
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port);
  });
}

async function findAvailablePort(
  preferredPort: number,
  maxAttempts = 10,
): Promise<number> {
  for (let offset = 0; offset < maxAttempts; offset += 1) {
    const port = preferredPort + offset;
    if (await isPortAvailable(port)) {
      if (offset > 0) {
        logger.warn(`Port ${preferredPort} is in use, using ${port} instead`);
      }
      return port;
    }
  }

  throw new Error(
    `No available port found in range ${preferredPort}-${preferredPort + maxAttempts - 1}`,
  );
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: true,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // PaaS (Railway) injects PORT and expects that exact bind.
  // Locally, fall back to finding a free port near the preferred one.
  const preferredPort = Number(process.env.PORT ?? 3000);
  const port =
    process.env.PORT != null && process.env.PORT !== ''
      ? preferredPort
      : await findAvailablePort(preferredPort);
  await app.listen(port);
  logger.log(`API listening on http://localhost:${port}`);
}
bootstrap();
