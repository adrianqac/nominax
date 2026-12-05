// Valores de relleno (nunca reales) para que los módulos que leen el entorno
// al cargarse se puedan importar en las pruebas sin base de datos.
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/nominax_test";
process.env.SESSION_SECRET ??= "clave-de-prueba-nunca-usar-en-produccion-1234567890";
