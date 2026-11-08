.PHONY: setup plan list validate sync test lint up down logs wp reset scaffold

setup:
	bun run agency setup

plan:
	bun run blocks:plan

list:
	bun run blocks:list

validate:
	bun run blocks:validate

sync:
	bun run blocks:sync

lint:
	bun run agency lint --all

test:
	bun run check

up:
	docker compose up -d

down:
	docker compose down

logs:
	docker compose logs -f wordpress

wp:
	./infrastructure/scripts/wp $(ARGS)

reset:
	docker compose down -v
	rm -f wordpress/site/.env

scaffold:
	bun run agency scaffold --config $(CONFIG) --out $(OUT)
