package com.core.inventory.stock;

import com.core.inventory.model.InventoryItem;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
class StockController {
    private final StockService stock;

    StockController(StockService stock) {
        this.stock = stock;
    }

    @GetMapping("/inventory/movements")
    List<StockMovement> history() {
        return stock.history();
    }

    @PostMapping("/inventory/receipts")
    @ResponseStatus(HttpStatus.CREATED)
    StockMovement receive(@Valid @RequestBody Receipt receipt) {
        return stock.receive(receipt);
    }

    // Internal routes are outside the gateway's /inventory prefix.
    @GetMapping("/internal/items")
    InventoryItem lookup(@RequestParam String sku) {
        return stock.lookup(sku);
    }

    @PutMapping("/internal/allocations/{orderId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void allocate(@PathVariable long orderId, @Valid @RequestBody Decision decision) {
        stock.apply(orderId, decision);
    }
}
