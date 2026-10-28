"""
Точка входа пакета MiniScadaBack при запуске через `python -m MiniScadaBack`.
"""

import sys
from MiniScadaBack.app import create_app, logger

if __name__ == "__main__":
    app_instance = create_app(start_poller=True)
    cfg = app_instance.config["SCADA_CONFIG"]
    logger.info("Запуск веб-сервера на %s:%d", cfg.HOST, cfg.PORT)
    app_instance.run(
        host=cfg.HOST,
        port=cfg.PORT,
        debug=cfg.DEBUG,
        threaded=True,
    )
