FROM python:3.12-alpine

RUN addgroup -S appgroup -g 10001 \
    && adduser -S appuser -u 10001 -G appgroup

WORKDIR /app
COPY --chown=appuser:appgroup server.py /app/server.py
COPY --chown=appuser:appgroup templates /app/templates

USER 10001:10001

ENV APP_ENV=local \
    APP_PORT=8080

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/health', timeout=2)" || exit 1

CMD ["python", "/app/server.py"]
