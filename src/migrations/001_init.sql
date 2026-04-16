-- Tabela de matérias-primas
CREATE TABLE IF NOT EXISTS materias_primas (
    id SERIAL PRIMARY KEY,
    descricao VARCHAR(255) NOT NULL,
    largura DECIMAL(10,3) NOT NULL,
    comprimento DECIMAL(10,3) NOT NULL,
    espessura DECIMAL(10,3) NOT NULL,
    quantidade DECIMAL(10,3) NOT NULL DEFAULT 0,
    estoque_minimo DECIMAL(10,3) NOT NULL DEFAULT 0,
    estoque_maximo DECIMAL(10,3) NOT NULL DEFAULT 0,
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (descricao, largura, comprimento, espessura)
);

-- Tabela de movimentações de stock
CREATE TABLE IF NOT EXISTS stocks (
    id SERIAL PRIMARY KEY,
    materia_prima_id INTEGER NOT NULL REFERENCES materias_primas(id) ON DELETE CASCADE,
    quer_reduzir BOOLEAN NOT NULL DEFAULT FALSE,
    quantidade DECIMAL(10,3) NOT NULL CHECK (quantidade > 0),
    quantidade_resultante DECIMAL(10,3) NOT NULL,
    observacao TEXT,
    data TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_stocks_materia_prima_id ON stocks(materia_prima_id);
CREATE INDEX IF NOT EXISTS idx_stocks_data ON stocks(data DESC);

-- Função para atualizar atualizado_em automaticamente
CREATE OR REPLACE FUNCTION update_atualizado_em()
RETURNS TRIGGER AS $$
BEGIN
    NEW.atualizado_em = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger na tabela materias_primas
DROP TRIGGER IF EXISTS trg_update_materias_primas_atualizado_em ON materias_primas;
CREATE TRIGGER trg_update_materias_primas_atualizado_em
    BEFORE UPDATE ON materias_primas
    FOR EACH ROW
    EXECUTE FUNCTION update_atualizado_em();
