package com.core.inventory.stock;

import jakarta.validation.constraints.*;
import java.util.UUID;

record Receipt(@NotNull UUID receiptId, @Positive long itemId,
               @Positive @Max(1_000_000_000) int quantity,
               @NotBlank @Size(max = 200) String reference) {}
