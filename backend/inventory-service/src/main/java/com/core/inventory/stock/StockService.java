package com.core.inventory.stock;

import com.core.inventory.events.EventOutbox;
import com.core.inventory.model.InventoryItem;
import com.core.inventory.repository.InventoryRepository;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Objects;

import static com.core.inventory.stock.Allocation.State.*;
import static com.core.inventory.stock.StockMovement.Type.*;

@Service
@Transactional
class StockService {
    private final InventoryRepository items;
    private final MovementRepository movements;
    private final AllocationRepository allocations;
    private final EventOutbox outbox;

    StockService(InventoryRepository items, MovementRepository movements,
                 AllocationRepository allocations, EventOutbox outbox) {
        this.items = items;
        this.movements = movements;
        this.allocations = allocations;
        this.outbox = outbox;
    }

    @Transactional(readOnly = true)
    public List<StockMovement> history() {
        return movements.findAll(Sort.by("id").descending());
    }

    @Transactional(readOnly = true)
    public InventoryItem lookup(String sku) {
        return items.findBySku(sku).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown product SKU."));
    }

    public StockMovement receive(Receipt receipt) {
        InventoryItem item = items.findLockedById(receipt.itemId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Inventory item no longer exists."));
        String reference = receipt.reference().trim();
        var previous = movements.findByReceiptId(receipt.receiptId());
        if (previous.isPresent()) {
            StockMovement recorded = previous.get();
            if (recorded.getItemId() != receipt.itemId() || recorded.getQuantityChange() != receipt.quantity()
                    || !recorded.getReference().equals(reference)) {
                throw conflict("This receipt has already been used with different details.");
            }
            return recorded;
        }
        if (item.getQuantity() + receipt.quantity() > 1_000_000_000) {
            throw conflict("Receipt would exceed the stock limit of 1,000,000,000 units.");
        }
        item.setQuantity(item.getQuantity() + receipt.quantity());
        return record(item, new StockMovement(item, RECEIPT, receipt.quantity(), 0, null,
                reference, receipt.receiptId()));
    }

    public void apply(long orderId, Decision decision) {
        // New orders pin the product identity. Pre-upgrade orders only have a SKU.
        var product = decision.itemId() == null
                ? items.findLockedBySku(decision.sku()) : items.findLockedById(decision.itemId());
        Allocation allocation = allocations.findById(orderId).orElse(null);
        boolean held = allocation != null;
        if (held) {
            if (allocation.quantity != decision.quantity() ||
                    (decision.itemId() != null && !Objects.equals(allocation.itemId, decision.itemId()))) {
                throw conflict("Order details do not match the original reservation.");
            }
            if (allocation.state == decision.state()) return;
            if (allocation.state != RESERVED) {
                throw conflict("Stock already " + allocation.state + ". Retry the matching order action.");
            }
        } else {
            // Only orders confirmed before stock tracking can ship without a reservation.
            if (decision.state() == SHIPPED && decision.itemId() != null) {
                throw conflict("Confirm the order to reserve stock before shipment.");
            }
            allocation = new Allocation(orderId, product.map(InventoryItem::getId).orElse(decision.itemId()),
                    decision.quantity(), decision.state());
            // A pending cancellation also fences off delayed confirmation requests.
            if (decision.state() == RELEASED) {
                allocations.save(allocation);
                return;
            }
        }

        InventoryItem item = product.orElseThrow(() -> conflict("The ordered product is no longer in inventory."));
        int quantity = decision.quantity();
        if (!held && item.getAvailable() < quantity) {
            throw conflict("Only " + item.getAvailable() + " units available. Receive stock before proceeding.");
        }

        StockMovement.Type type = switch (decision.state()) {
            case RESERVED -> RESERVATION;
            case RELEASED -> RELEASE;
            case SHIPPED -> SHIPMENT;
        };
        int onHandChange = type == SHIPMENT ? -quantity : 0;
        int reservedChange = held ? -quantity : quantity;
        if (type == SHIPMENT && !held) reservedChange = 0;
        item.setQuantity(item.getQuantity() + onHandChange);
        item.setReserved(item.getReserved() + reservedChange);
        allocation.state = decision.state();
        allocations.save(allocation);
        record(item, new StockMovement(item, type, onHandChange, reservedChange, orderId, null, null));
    }

    private StockMovement record(InventoryItem item, StockMovement movement) {
        items.flush(); // Include the new revision in the inventory event.
        outbox.enqueue("UPDATED", "inventory", item.getId(), item);
        return movements.save(movement);
    }

    private static ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
