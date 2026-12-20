# SELpdf — una App by Profesor Sel

Lector y gestor PDF local, multiplataforma, con conversor de imágenes previo preservado.

**Producción histórica:** https://profesel2020-creator.github.io/imagenes-a-pdf/
**Desarrollo:** rama de visor 0.1.0; el visor nuevo no reemplaza la publicación anterior hasta aprobar las pruebas y desplegarlo deliberadamente.

## Construcción
Node.js 22+ y npm. Dependencias fijadas en package-lock.json.

```sh
npm ci
npm run build
npm run serve
# http://127.0.0.1:4173/
npx playwright install chromium
npm test
```

El build genera `dist/` (no se versiona), incluyendo todos los recursos PDF.js y sus licencias, el visor, el conversor de imágenes conservado y un manifiesto/service worker con caché versionado. El sitio debe servirse por HTTP (localhost) o HTTPS, no abrirse directamente como archivo HTML. Ningún archivo abierto se envía a un servidor.

## Alcance 0.1.0
- Lectura de PDF local, hasta ocho pestañas, navegación y rotación de la vista, zoom, selección y búsqueda de texto, miniaturas y marcadores.
- Relleno AcroForm básico (sin ejecutar JavaScript de los PDF), anotaciones de resaltado, texto libre y dibujo.
- Guardar copia PDF; no se sobrescribe el original. No se certifica ni valida firma digital. Modificar un PDF firmado puede invalidar su firma.
- Compartir desde dispositivos compatibles, impresión básica en navegador (hasta 80 páginas por operación, no impresión de precisión).
- PWA responsive; después de la primera carga completa, recursos disponibles offline. La caché contiene código y recursos, no los documentos. Los cambios sin guardar se pierden si se cierra forzosamente el navegador.
- Conversor existente de imágenes a PDF en `converter.html`, con opción para cámara en equipos compatibles. El archivo fuente original `index.html` conserva su contenido y se transforma solo durante el build.
- Asociación de archivos PDF para PWA instalada en navegadores que admiten File Handling API. Si no se admite, abrir desde el selector.

## Despliegue y dispositivos
GitHub Actions verifica y empaqueta `dist/` como artefacto SELpdf-PWA. Luego de aprobar la rama y fusionarla, configurar Pages para utilizar GitHub Actions y ejecutar manualmente “Publicar SELpdf PWA” en main. No publicar una rama de desarrollo sobre el sitio activo.
Windows y macOS: instalar el sitio por el navegador compatible. Android: instalar desde Chrome/Edge; iOS: añadir a pantalla de inicio desde Safari. Probar cada dispositivo antes de considerarlo soportado. No se incluyen instalador nativo, APK ni asociación obligatoria del sistema en esta versión.

## Plan maestro
1. Validar lector, impresión, contraseñas, anotaciones, formularios y compatibilidad real Windows, macOS, Android e iOS.
2. Implementar organización no destructiva: combinar, extraer, dividir, reordenar, rotar páginas permanentemente, compresión configurable, protección y restauración de sesión.
3. OCR local (español/inglés), captura móvil multipágina, perspectiva, extracción de figuras y tablas, PDF con texto seleccionable.
4. Formas de firma gráfica y certificados, validar con corpus de documentos firmados, XFA y PDF complejos; diferenciar firma gráfica de criptográfica.
5. Integraciones SELapps Manager, SELClaves/CIT/SELBio mediante interfaces documentadas; escritorio nativo y Android si la PWA no cubre las necesidades.
6. Evaluación de compatibilidad y seguridad antes de sustituir Acrobat Reader; auditoría de dependencias y de rendimiento (documentos grandes, permisos y datos sensibles).

No es aún un reemplazo completo de Acrobat Reader. Mantenerlo disponible hasta completar la matriz de aceptación.
