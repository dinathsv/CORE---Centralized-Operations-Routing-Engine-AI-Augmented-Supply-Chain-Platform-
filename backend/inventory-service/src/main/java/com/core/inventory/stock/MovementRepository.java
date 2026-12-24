package com.core.inventory.stock;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface MovementRepository extends JpaRepository<StockMovement, Long> {
    Optional<StockMovement> findByReceiptId(UUID receiptId);
}
